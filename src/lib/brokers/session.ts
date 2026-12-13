import "server-only";
/**
 * Broker session cookie: AES-256-GCM encrypted (authenticated), httpOnly, Secure, SameSite=Strict.
 * Key = SHA-256(SESSION_SECRET || KITE_API_SECRET || ANGEL_API_SECRET). Each cookie is bound to its
 * broker with GCM additional data, so a Kite cookie can't be replayed as an Angel One cookie.
 *
 * Broker tokens (Kite access_token, Angel One jwtToken) live ONLY inside this cookie and in
 * server memory while a request runs. They are never returned in a JSON body, never placed in
 * Zustand or localStorage, and never handed to browser code (no client WebSocket auth).
 * Angel One's feedToken and refreshToken are not kept at all.
 */
import { createCipheriv, createDecipheriv, createHash, randomBytes } from "node:crypto";
import type { BrokerSession } from "./types";

export const KITE_COOKIE = "twai_kite";
export const ANGEL_COOKIE = "twai_angel";

function key(): Buffer | null {
  const secret = process.env.SESSION_SECRET?.trim() || process.env.KITE_API_SECRET?.trim() || process.env.ANGEL_API_SECRET?.trim();
  if (!secret) return null;
  return createHash("sha256").update(`twai-session:${secret}`).digest();
}

export type SessionPurpose = typeof KITE_COOKIE | typeof ANGEL_COOKIE;

function aad(purpose: SessionPurpose): Buffer {
  return Buffer.from(`twai-session-v2:${purpose}`, "utf8");
}

export function sealSession(s: BrokerSession, purpose: SessionPurpose): string {
  const k = key();
  if (!k) throw new Error("No secret available to seal the session");
  const iv = randomBytes(12);
  const c = createCipheriv("aes-256-gcm", k, iv);
  c.setAAD(aad(purpose));
  const enc = Buffer.concat([c.update(JSON.stringify(s), "utf8"), c.final()]);
  return Buffer.concat([iv, c.getAuthTag(), enc]).toString("base64url");
}

export function unsealSession(token: string | undefined | null, purpose: SessionPurpose): BrokerSession | null {
  if (!token) return null;
  const k = key();
  if (!k) return null;
  try {
    const raw = Buffer.from(token, "base64url");
    const iv = raw.subarray(0, 12);
    const tag = raw.subarray(12, 28);
    const enc = raw.subarray(28);
    const d = createDecipheriv("aes-256-gcm", k, iv);
    d.setAAD(aad(purpose));
    d.setAuthTag(tag);
    const s = JSON.parse(Buffer.concat([d.update(enc), d.final()]).toString("utf8")) as BrokerSession;
    if (!s.accessToken || s.expiresAt < Date.now()) return null;
    return s;
  } catch {
    return null;
  }
}

/**
 * Cookie attributes for a broker session. Secure everywhere except plain-http localhost
 * (local dev / e2e), where browsers would drop a Secure cookie set over http.
 */
export function brokerCookieOptions(url: URL, expiresAt: number) {
  const localHttp = url.protocol === "http:" && ["localhost", "127.0.0.1", "[::1]"].includes(url.hostname);
  return {
    httpOnly: true,
    secure: !localHttp,
    sameSite: "strict" as const,
    path: "/api",
    expires: new Date(expiresAt),
  };
}

/** Expire a broker cookie at its current path (/api) and at the legacy path (/). */
export function clearBrokerCookieHeaders(name: SessionPurpose): string[] {
  const gone = "Max-Age=0; Expires=Thu, 01 Jan 1970 00:00:00 GMT; HttpOnly; SameSite=Strict";
  return [`${name}=; Path=/api; ${gone}`, `${name}=; Path=/; ${gone}`];
}
