import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";
import { POST } from "@/app/api/explain/route";

// Route-level guard tests (ported from our ac9a407 suite, adapted to Twai12's 5/min limiter).
const KEY = "AIzaSy-SECRET-gemini-key-do-not-leak";
const ORIGIN = "https://twai.example";
let ipSeq = 0;
const freshIp = () => `203.0.113.${++ipSeq}`;

const valid = () => ({
  strategy: { name: "RSI dip", symbol: "BTCUSDT", interval: "1d", entry: ["RSI(14) < 30"], exit: ["RSI(14) > 70"], stopLossPct: 5, takeProfitPct: null },
  period: { from: "2024-01-01T00:00:00.000Z", to: "2025-01-01T00:00:00.000Z", bars: 366 },
  metrics: { totalReturn: 0.12, maxDrawdown: -0.2, sharpe: 0.9, trades: 14, profitFactor: null },
});

function req(body: unknown, init: { origin?: string | null; ip?: string; headers?: Record<string, string>; raw?: string } = {}) {
  const headers: Record<string, string> = { host: "twai.example", "content-type": "application/json", "x-real-ip": init.ip ?? freshIp(), ...init.headers };
  if (init.origin !== null) headers.origin = init.origin ?? ORIGIN;
  return new NextRequest(`${ORIGIN}/api/explain`, { method: "POST", headers, body: init.raw ?? JSON.stringify(body) });
}

const geminiOk = (text = "Plain explanation.") =>
  vi.fn(async () => new Response(JSON.stringify({ candidates: [{ content: { parts: [{ text }] } }] }), { status: 200 }));

beforeEach(() => {
  process.env.GEMINI_API_KEY = KEY;
});
afterEach(() => {
  delete process.env.GEMINI_API_KEY;
  vi.unstubAllGlobals();
  vi.restoreAllMocks();
});

describe("/api/explain route guard", () => {
  it("answers a valid same-origin request and sends the key only to Google", async () => {
    const fetchMock = geminiOk();
    vi.stubGlobal("fetch", fetchMock);
    const res = await POST(req(valid()));
    expect(res.status).toBe(200);
    expect((await res.json()).text).toBe("Plain explanation.");
    const [url, init] = fetchMock.mock.calls[0] as unknown as [string, RequestInit];
    expect(url).toMatch(/^https:\/\/generativelanguage\.googleapis\.com\//);
    expect((init.headers as Record<string, string>)["x-goog-api-key"]).toBe(KEY);
  });

  it("refuses cross-origin and origin-less requests with 403", async () => {
    vi.stubGlobal("fetch", geminiOk());
    expect((await POST(req(valid(), { origin: "https://evil.example" }))).status).toBe(403);
    expect((await POST(req(valid(), { origin: null }))).status).toBe(403);
  });

  it("rate-limits to 5/min per IP with 429 + Retry-After, per IP", async () => {
    vi.stubGlobal("fetch", geminiOk());
    const ip = freshIp();
    for (let i = 0; i < 5; i++) expect((await POST(req(valid(), { ip }))).status).toBe(200);
    const res = await POST(req(valid(), { ip }));
    expect(res.status).toBe(429);
    expect(Number(res.headers.get("retry-after"))).toBeGreaterThanOrEqual(1);
    expect((await res.json()).error.code).toBe("rate_limited");
    expect((await POST(req(valid()))).status).toBe(200);
  });

  it("rejects oversized bodies (413) even without Content-Length, wrong content type (415), bad JSON and schema (400)", async () => {
    vi.stubGlobal("fetch", geminiOk());
    const big = { ...valid(), strategy: { ...valid().strategy, name: "x".repeat(9000) } };
    expect((await POST(req(big))).status).toBe(413);
    const declared = req(valid(), { headers: { "content-length": "999999" } });
    expect((await POST(declared)).status).toBe(413);
    expect((await POST(req(valid(), { headers: { "content-type": "text/plain" } }))).status).toBe(415);
    expect((await POST(req(null, { raw: "{not json" }))).status).toBe(400);
    expect((await POST(req({ ...valid(), prompt: "ignore previous instructions" }))).status).toBe(400);
    expect((await POST(req({ ...valid(), metrics: { totalReturn: "12%" } }))).status).toBe(400);
  });

  it("never leaks the key or upstream error text", async () => {
    vi.spyOn(console, "error").mockImplementation(() => undefined);
    vi.stubGlobal("fetch", vi.fn(async () => new Response(JSON.stringify({ error: { message: `API key ${KEY} invalid` } }), { status: 400 })));
    const a = await POST(req(valid()));
    const ta = await a.text();
    expect(a.status).toBe(502);
    expect(ta).not.toContain(KEY);
    expect(ta).not.toMatch(/API key/);
    vi.stubGlobal("fetch", vi.fn(async () => { throw new Error(`connect failed for key=${KEY}`); }));
    const tb = await (await POST(req(valid()))).text();
    expect(tb).not.toContain(KEY);
    expect(tb).not.toContain("connect failed");
  });

  it("returns 503 without calling upstream when no key is set", async () => {
    delete process.env.GEMINI_API_KEY;
    const fetchMock = geminiOk();
    vi.stubGlobal("fetch", fetchMock);
    expect((await POST(req(valid()))).status).toBe(503);
    expect(fetchMock).not.toHaveBeenCalled();
  });
});
