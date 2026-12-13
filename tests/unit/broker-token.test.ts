import { readdirSync, readFileSync, statSync, existsSync } from "node:fs";
import { join } from "node:path";
import { afterEach, beforeEach, describe, expect, it, vi } from "vitest";
import { NextRequest } from "next/server";

const TOKEN = "kite-ACCESS-token-1234567890abcdef";
const JWT = "eyJhbGciOiJIUzUxMiJ9.angel-JWT-secret-payload.sig";
const jar = new Map<string, string>();

vi.mock("next/headers", () => ({
  cookies: async () => ({ get: (n: string) => (jar.has(n) ? { name: n, value: jar.get(n)! } : undefined) }),
}));

const ENV = { SESSION_SECRET: "test-secret-0123456789-abcdefghijklmnop", KITE_API_KEY: "kite_key", KITE_API_SECRET: "kite_secret", ANGEL_API_KEY: "angel_key" };

beforeEach(() => {
  jar.clear();
  for (const [k, v] of Object.entries(ENV)) process.env[k] = v;
});
afterEach(() => {
  for (const k of Object.keys(ENV)) delete process.env[k];
  vi.restoreAllMocks();
});

const session = (accessToken: string) => ({ accessToken, userId: "AB1234", userName: "Test User", expiresAt: Date.now() + 3600_000 });

describe("broker session cookie", () => {
  it("encrypts the token: the sealed value never contains it in any encoding", async () => {
    const { sealSession, unsealSession, KITE_COOKIE } = await import("@/lib/brokers/session");
    const sealed = sealSession(session(TOKEN), KITE_COOKIE);
    expect(sealed).not.toContain(TOKEN);
    expect(Buffer.from(sealed, "base64url").toString("latin1")).not.toContain(TOKEN);
    expect(unsealSession(sealed, KITE_COOKIE)?.accessToken).toBe(TOKEN);
  });

  it("binds each cookie to its broker and rejects tampering or expiry", async () => {
    const { sealSession, unsealSession, KITE_COOKIE, ANGEL_COOKIE } = await import("@/lib/brokers/session");
    const sealed = sealSession(session(TOKEN), KITE_COOKIE);
    expect(unsealSession(sealed, ANGEL_COOKIE)).toBeNull();
    const raw = Buffer.from(sealed, "base64url");
    raw.writeUInt8(raw.readUInt8(raw.length - 1) ^ 1, raw.length - 1);
    expect(unsealSession(raw.toString("base64url"), KITE_COOKIE)).toBeNull();
    const old = sealSession({ ...session(TOKEN), expiresAt: Date.now() - 1 }, KITE_COOKIE);
    expect(unsealSession(old, KITE_COOKIE)).toBeNull();
  });

  it("uses httpOnly, Secure, SameSite=Strict, scoped to /api (Secure off only for http://localhost)", async () => {
    const { brokerCookieOptions } = await import("@/lib/brokers/session");
    const prod = brokerCookieOptions(new URL("https://twai.example/api/x"), Date.now() + 1000);
    expect(prod).toMatchObject({ httpOnly: true, secure: true, sameSite: "strict", path: "/api" });
    expect(brokerCookieOptions(new URL("http://twai.example/api/x"), 0).secure).toBe(true);
    expect(brokerCookieOptions(new URL("http://127.0.0.1:3100/api/x"), 0).secure).toBe(false);
  });
});

describe("no route hands a broker token to the browser", () => {
  it("Kite callback sets an encrypted httpOnly cookie and puts no token in the redirect", async () => {
    const { kite } = await import("@/lib/brokers/kite");
    vi.spyOn(kite, "createSession").mockResolvedValue(session(TOKEN));
    const { GET } = await import("@/app/api/broker/kite/callback/route");
    const res = await GET(new NextRequest("https://twai.example/api/broker/kite/callback?status=success&request_token=rt"));
    const loc = res.headers.get("location") ?? "";
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(loc).not.toContain(TOKEN);
    expect(setCookie).toMatch(/twai_kite=/);
    expect(setCookie).not.toContain(TOKEN);
    expect(setCookie).toMatch(/HttpOnly/i);
    expect(setCookie).toMatch(/Secure/i);
    expect(setCookie).toMatch(/SameSite=strict/i);
    expect(await res.text()).not.toContain(TOKEN);
  });

  it("Angel One login returns only ok + userName; JWT stays in the cookie", async () => {
    const { angel } = await import("@/lib/brokers/angel");
    vi.spyOn(angel, "createSession").mockResolvedValue(session(JWT));
    const { POST } = await import("@/app/api/broker/angel/login/route");
    const req = new NextRequest("https://twai.example/api/broker/angel/login", {
      method: "POST",
      body: JSON.stringify({ clientCode: "AB1234", pin: "1234", totp: "123456" }),
    });
    const res = await POST(req);
    const body = await res.json();
    expect(body).toEqual({ ok: true, userName: "Test User" });
    expect(JSON.stringify(body)).not.toContain(JWT);
    const setCookie = res.headers.get("set-cookie") ?? "";
    expect(setCookie).not.toContain(JWT);
    expect(setCookie).toMatch(/HttpOnly/i);
  });

  it("/api/status reports connection booleans but never the token", async () => {
    const { sealSession, KITE_COOKIE, ANGEL_COOKIE } = await import("@/lib/brokers/session");
    jar.set(KITE_COOKIE, sealSession(session(TOKEN), KITE_COOKIE));
    jar.set(ANGEL_COOKIE, sealSession(session(JWT), ANGEL_COOKIE));
    const { GET } = await import("@/app/api/status/route");
    const text = await (await GET()).text();
    expect(JSON.parse(text).kite.connected).toBe(true);
    expect(JSON.parse(text).angel.connected).toBe(true);
    expect(text).not.toContain(TOKEN);
    expect(text).not.toContain(JWT);
  });

  it("logout expires the cookie at /api and the legacy / path", async () => {
    const { POST } = await import("@/app/api/broker/kite/logout/route");
    const res = await POST();
    const all = res.headers.getSetCookie();
    expect(all.some((c) => /twai_kite=;.*Path=\/api;/.test(c))).toBe(true);
    expect(all.some((c) => /twai_kite=;.*Path=\/;/.test(c))).toBe(true);
  });
});

describe("static guarantees", () => {
  const SRC = join(__dirname, "../../src");
  const walk = (d: string): string[] =>
    readdirSync(d).flatMap((f) => (statSync(join(d, f)).isDirectory() ? walk(join(d, f)) : [join(d, f)]));

  it("the ticker-auth route that returned the Kite token is gone", () => {
    expect(existsSync(join(SRC, "app/api/broker/kite/ticker-auth/route.ts"))).toBe(false);
  });

  it("no client module touches broker tokens, the session module, or opens a Kite WebSocket", () => {
    const offenders = walk(SRC)
      .filter((f) => /\.(t|j)sx?$/.test(f))
      .filter((f) => /^["']use client["']/m.test(readFileSync(f, "utf8")))
      .filter((f) => /accessToken|access_token|jwtToken|feedToken|ticker-auth|ws\.kite\.trade|brokers\/session/.test(readFileSync(f, "utf8")));
    expect(offenders).toEqual([]);
  });

  it("no persisted store or JSON response serialises a session object", () => {
    const routeFiles = walk(join(SRC, "app/api")).filter((f) => f.endsWith("route.ts"));
    for (const f of routeFiles) {
      const s = readFileSync(f, "utf8");
      // e.g. json(session), json(auth.session), json({ session }), json({ ...session })
      expect(s, f).not.toMatch(/NextResponse\.json\(\s*(auth\.)?session\b|NextResponse\.json\(\{[^}]*(\.\.\.|[{,]\s*)session\s*[,}]/);
      expect(s, f).not.toMatch(/accessToken/);
    }
  });
});
