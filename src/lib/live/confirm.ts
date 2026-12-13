/**
 * Order confirmation tokens: short-lived, HMAC-SHA256 signed and bound to the exact
 * order fields and the Angel client. Format: v1.<expiresAtMs>.<nonce>.<sig>
 * The nonce is claimed once in the audit log (unique), so a token cannot be replayed.
 */
import { createHash, createHmac, randomBytes, timingSafeEqual } from "node:crypto";
import type { LiveOrder } from "@/lib/brokers/angel-orders";

export const CONFIRM_TTL_MS = 60_000;

/** Fixed field order so the same order always signs the same way. */
export function canonicalOrder(o: LiveOrder): string {
  return JSON.stringify([
    o.exchange,
    o.tradingsymbol,
    o.symboltoken,
    o.side,
    o.orderType,
    o.product,
    o.duration,
    o.quantity,
    Number(o.price.toFixed(2)),
    Number(o.triggerPrice.toFixed(2)),
  ]);
}

function key(secret: string): Buffer {
  return createHash("sha256").update(`twai-live-confirm:${secret}`).digest();
}

function sign(secret: string, payload: string): string {
  return createHmac("sha256", key(secret)).update(payload).digest("base64url");
}

export function newNonce(): string {
  return randomBytes(12).toString("base64url");
}

export function signConfirmation(order: LiveOrder, userId: string, now: number, secret: string, nonce = newNonce()): { token: string; expiresAt: number; nonce: string } {
  const expiresAt = now + CONFIRM_TTL_MS;
  const sig = sign(secret, `${expiresAt}|${nonce}|${userId}|${canonicalOrder(order)}`);
  return { token: `v1.${expiresAt}.${nonce}.${sig}`, expiresAt, nonce };
}

export type VerifyResult = { ok: true; nonce: string } | { ok: false; reason: "malformed" | "expired" | "mismatch" };

export function verifyConfirmation(token: unknown, order: LiveOrder, userId: string, now: number, secret: string): VerifyResult {
  if (typeof token !== "string") return { ok: false, reason: "malformed" };
  const m = /^v1\.(\d{10,16})\.([A-Za-z0-9_-]{8,64})\.([A-Za-z0-9_-]{20,128})$/.exec(token);
  if (!m) return { ok: false, reason: "malformed" };
  const expiresAt = Number(m[1]);
  const nonce = m[2]!;
  const expected = Buffer.from(sign(secret, `${expiresAt}|${nonce}|${userId}|${canonicalOrder(order)}`));
  const given = Buffer.from(m[3]!);
  if (expected.length !== given.length || !timingSafeEqual(expected, given)) return { ok: false, reason: "mismatch" };
  if (now > expiresAt || expiresAt - now > CONFIRM_TTL_MS + 5_000) return { ok: false, reason: "expired" };
  return { ok: true, nonce };
}
