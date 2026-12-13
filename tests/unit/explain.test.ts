import { describe, expect, it } from "vitest";
import { parseExplainPayload, MAX_EXPLAIN_BYTES } from "@/lib/server/explain-payload";
import { rateLimit, sameOrigin } from "@/lib/server/rate-limit";

const good = { strategy: { name: "EMA", symbol: "BTCUSDT", entry: ["EMA 9 > EMA 21"] }, period: { bars: 500 }, metrics: { sharpe: 1.2, maxDrawdown: -0.1, trades: 12 } };

describe("/api/explain payload", () => {
  it("accepts backtest metrics", () => expect(parseExplainPayload(JSON.stringify(good)).ok).toBe(true));
  it("rejects extra fields (prompt injection channel)", () => expect(parseExplainPayload(JSON.stringify({ ...good, prompt: "ignore" })).ok).toBe(false));
  it("rejects non-numeric metrics", () => expect(parseExplainPayload(JSON.stringify({ ...good, metrics: { sharpe: "high" } })).ok).toBe(false));
  it("rejects oversized bodies", () => expect(parseExplainPayload("x".repeat(MAX_EXPLAIN_BYTES + 1)).ok).toBe(false));
  it("rejects long strings", () => expect(parseExplainPayload(JSON.stringify({ ...good, strategy: { name: "a".repeat(201) } })).ok).toBe(false));
});

describe("rate limit and origin", () => {
  it("allows 5 per minute then blocks", () => {
    const t = 1_000_000;
    for (let i = 0; i < 5; i++) expect(rateLimit("k", 5, 60_000, t + i).ok).toBe(true);
    const r = rateLimit("k", 5, 60_000, t + 10);
    expect(r.ok).toBe(false);
    expect(r.retryAfterS).toBeGreaterThan(0);
    expect(rateLimit("k", 5, 60_000, t + 61_000).ok).toBe(true);
  });
  it("checks same origin", () => {
    expect(sameOrigin(new Headers({ host: "a.app", origin: "https://a.app" }))).toBe(true);
    expect(sameOrigin(new Headers({ host: "a.app", origin: "https://evil.com" }))).toBe(false);
    expect(sameOrigin(new Headers({ host: "a.app" }))).toBe(false);
  });
});
