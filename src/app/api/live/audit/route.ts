import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/brokers/route-helpers";
import { noStore, requireLive } from "@/lib/live/server";

export const dynamic = "force-dynamic";

/** GET: the latest 100 audit entries for the signed-in Angel One client (plus kill-switch changes). */
export async function GET(req: NextRequest) {
  const g = await requireLive(req);
  if ("response" in g) return g.response;
  try {
    return NextResponse.json({ entries: await g.deps.store.recentAudit(g.session.userId, 100) }, noStore);
  } catch (e) {
    return jsonError(`Audit log unavailable: ${(e as Error).message.slice(0, 160)}`, 503, "db_unavailable");
  }
}
