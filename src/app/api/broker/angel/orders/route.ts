import { NextResponse, type NextRequest } from "next/server";
import { angel } from "@/lib/brokers/angel";
import { brokerErrorResponse, jsonError } from "@/lib/brokers/route-helpers";
import { failureResponse, noStore, requireLive } from "@/lib/live/server";
import { cancelLiveOrder, placeLiveOrder } from "@/lib/live/service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** GET: today's Angel One order book. */
export async function GET(req: NextRequest) {
  const g = await requireLive(req);
  if ("response" in g) return g.response;
  try {
    return NextResponse.json({ orders: await angel.orderBook(g.session), fetchedAt: Date.now() }, noStore);
  } catch (e) {
    return brokerErrorResponse(e);
  }
}

/** POST { order, confirmation }: place a live order. The confirmation comes from /orders/preview. */
export async function POST(req: NextRequest) {
  const g = await requireLive(req, { mutation: true, orderRate: true });
  if ("response" in g) return g.response;
  let body: { order?: unknown; confirmation?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400, "bad_request");
  }
  const r = await placeLiveOrder(g.deps, g.session, body.order, body.confirmation);
  if (!r.ok) return failureResponse(r);
  return NextResponse.json(r, noStore);
}

/** DELETE ?orderid=…&variety=NORMAL|STOPLOSS: cancel an open order. */
export async function DELETE(req: NextRequest) {
  const g = await requireLive(req, { mutation: true, orderRate: true });
  if ("response" in g) return g.response;
  const r = await cancelLiveOrder(g.deps, g.session, req.nextUrl.searchParams.get("orderid") ?? undefined, req.nextUrl.searchParams.get("variety"));
  if (!r.ok) return failureResponse(r);
  return NextResponse.json(r, noStore);
}
