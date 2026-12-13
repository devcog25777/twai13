import "server-only";
/** Wires the live service to Angel One, Postgres and the request (session, origin, rate limit). */
import { NextResponse, type NextRequest } from "next/server";
import { angel } from "@/lib/brokers/angel";
import { jsonError, requireAngel } from "@/lib/brokers/route-helpers";
import type { BrokerSession } from "@/lib/brokers/types";
import { rateLimit, sameOrigin } from "@/lib/server/rate-limit";
import { clientAllowed, liveConfig, liveDisabledMessage } from "./config";
import { limitsFromEnv } from "./risk";
import type { Failure, LiveDeps } from "./service";
import { postgresStore } from "./store-postgres";

export function liveDeps(): LiveDeps {
  return {
    store: postgresStore,
    limits: limitsFromEnv(),
    secret: process.env.SESSION_SECRET!.trim(),
    now: () => Date.now(),
    broker: {
      scrip: (exchange, symbol) => angel.scrip(exchange, symbol),
      ltp: async (session, exchange, symbol) => {
        const name = `${exchange}:${symbol}`;
        const q = (await angel.quotes(session, [name]))[name];
        return q && q.lastPrice > 0 ? q.lastPrice : null;
      },
      positions: (s) => angel.positions(s),
      orderBook: (s) => angel.orderBook(s),
      placeOrder: (s, o, tag) => angel.placeOrder(s, o, tag),
      cancelOrder: (s, id, v) => angel.cancelOrder(s, id, v),
    },
  };
}

/**
 * Gate for every live route: server flag + DB, Angel session from the sealed cookie,
 * allowed client, and for mutations the same-origin check and order rate limits.
 */
export async function requireLive(
  req: NextRequest,
  opts: { mutation?: boolean; orderRate?: boolean } = {},
): Promise<{ session: BrokerSession; deps: LiveDeps } | { response: NextResponse }> {
  const cfg = liveConfig();
  if (!cfg.enabled) return { response: jsonError(liveDisabledMessage(cfg), 403, "live_disabled") };
  if (opts.mutation && !sameOrigin(req.headers)) return { response: jsonError("Cross-site request refused.", 403, "bad_origin") };
  const auth = await requireAngel();
  if ("response" in auth) return auth;
  if (!clientAllowed(cfg, auth.session.userId)) {
    return { response: jsonError("This Angel One client is not on the server's LIVE_ALLOWED_CLIENT_CODES list.", 403, "client_not_allowed") };
  }
  if (opts.orderRate) {
    const id = auth.session.userId;
    const perSec = rateLimit(`live:s:${id}`, 5, 1_000);
    const perMin = perSec.ok ? rateLimit(`live:m:${id}`, 100, 60_000) : perSec;
    if (!perSec.ok || !perMin.ok) {
      const retry = Math.max(perSec.retryAfterS, perMin.retryAfterS);
      const res = jsonError(`Too many live order requests (limit 5 per second, 100 per minute). Try again in ${retry}s.`, 429, "rate_limited");
      res.headers.set("Retry-After", String(retry));
      return { response: res };
    }
  }
  return { session: auth.session, deps: liveDeps() };
}

export function failureResponse(f: Failure) {
  return NextResponse.json({ error: { message: f.message, code: f.code }, risk: f.risk ?? null }, { status: f.status, headers: { "Cache-Control": "no-store" } });
}

export const noStore = { headers: { "Cache-Control": "no-store" } };
