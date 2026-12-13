import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/brokers/route-helpers";
import { failureResponse, noStore, requireLive } from "@/lib/live/server";
import { previewLiveOrder } from "@/lib/live/service";

export const dynamic = "force-dynamic";
export const maxDuration = 30;

/** POST { order }: summary, risk check and a 60 s confirmation token bound to these exact fields. */
export async function POST(req: NextRequest) {
  const g = await requireLive(req, { mutation: true });
  if ("response" in g) return g.response;
  let body: { order?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400, "bad_request");
  }
  const r = await previewLiveOrder(g.deps, g.session, body.order);
  if (!r.ok) return failureResponse(r);
  return NextResponse.json(r, noStore);
}
