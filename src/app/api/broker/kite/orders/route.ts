import { NextResponse, type NextRequest } from "next/server";
import { kite } from "@/lib/brokers/kite";
import { brokerErrorResponse, jsonError, requireKite } from "@/lib/brokers/route-helpers";
import type { OrderRequest } from "@/lib/brokers/types";

export const dynamic = "force-dynamic";

export async function GET() {
  const auth = await requireKite();
  if ("response" in auth) return auth.response;
  try {
    return NextResponse.json({ orders: await kite.orders(auth.session) }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    return brokerErrorResponse(e);
  }
}

/**
 * Live order placement through Kite: not available yet. Refused before reading the session,
 * because this path lacks order confirmation, risk limits, a kill switch and an audit log.
 * Live orders go through the Angel One routes under /api/broker/angel/orders instead.
 */
export async function POST(req: NextRequest) {
  if (!kite.liveOrdersEnabled()) return jsonError("Live orders through Kite are not available yet.", 403, "live_disabled");
  const auth = await requireKite();
  if ("response" in auth) return auth.response;
  let body: Partial<OrderRequest>;
  try {
    body = (await req.json()) as Partial<OrderRequest>;
  } catch {
    return jsonError("Invalid JSON", 400, "bad_request");
  }
  const okEnum = <T extends string>(v: unknown, set: readonly T[]): v is T => typeof v === "string" && (set as readonly string[]).includes(v);
  if (
    !okEnum(body.exchange, ["NSE", "BSE", "MCX", "NFO", "BFO", "CDS"] as const) ||
    typeof body.tradingsymbol !== "string" ||
    !okEnum(body.transactionType, ["BUY", "SELL"] as const) ||
    !okEnum(body.orderType, ["MARKET", "LIMIT", "SL", "SL-M"] as const) ||
    !okEnum(body.product, ["CNC", "MIS", "NRML"] as const) ||
    !Number.isInteger(body.quantity) ||
    (body.quantity ?? 0) <= 0
  ) {
    return jsonError("Invalid order fields", 400, "bad_request");
  }
  try {
    const r = await kite.placeOrder(auth.session, body as OrderRequest);
    return NextResponse.json(r);
  } catch (e) {
    return brokerErrorResponse(e);
  }
}
