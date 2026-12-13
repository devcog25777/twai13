import "server-only";
import type { NextRequest } from "next/server";

/** The origin this request was addressed to, honouring the proxy headers Vercel sets. */
function requestOrigin(req: NextRequest): string {
  const host = req.headers.get("x-forwarded-host")?.split(",")[0]?.trim() || req.headers.get("host") || req.nextUrl.host;
  const proto = req.headers.get("x-forwarded-proto")?.split(",")[0]?.trim() || req.nextUrl.protocol.replace(":", "");
  return `${proto}://${host}`.toLowerCase();
}

/**
 * Same-origin check for browser-only endpoints. Requires an Origin header equal to this
 * site's origin; without Origin, falls back to Sec-Fetch-Site: same-origin. Anything else
 * (other sites, curl without headers) is refused.
 */
export function isSameOrigin(req: NextRequest): boolean {
  const origin = req.headers.get("origin");
  if (origin) return origin.toLowerCase() === requestOrigin(req);
  return req.headers.get("sec-fetch-site") === "same-origin";
}

export function clientIp(req: NextRequest): string {
  return (
    req.headers.get("x-real-ip")?.trim() ||
    req.headers.get("x-forwarded-for")?.split(",")[0]?.trim() ||
    "unknown"
  );
}

/** Read the body as text, refusing more than `maxBytes` (whatever Content-Length claims). */
export async function readBodyCapped(req: NextRequest, maxBytes: number): Promise<{ ok: true; text: string } | { ok: false }> {
  const declared = Number(req.headers.get("content-length") ?? NaN);
  if (Number.isFinite(declared) && declared > maxBytes) return { ok: false };
  if (!req.body) return { ok: true, text: "" };
  const reader = req.body.getReader();
  const chunks: Uint8Array[] = [];
  let size = 0;
  for (;;) {
    const { done, value } = await reader.read();
    if (done) break;
    size += value.byteLength;
    if (size > maxBytes) {
      await reader.cancel().catch(() => undefined);
      return { ok: false };
    }
    chunks.push(value);
  }
  return { ok: true, text: new TextDecoder().decode(Buffer.concat(chunks)) };
}
