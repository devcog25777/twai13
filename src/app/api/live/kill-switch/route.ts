import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/brokers/route-helpers";
import { failureResponse, noStore, requireLive } from "@/lib/live/server";
import { setKillSwitch } from "@/lib/live/service";

export const dynamic = "force-dynamic";
export const maxDuration = 60;

/** POST { engaged: boolean, confirm: "ENGAGE" | "RELEASE", reason? } */
export async function POST(req: NextRequest) {
  const g = await requireLive(req, { mutation: true });
  if ("response" in g) return g.response;
  let body: { engaged?: unknown; confirm?: unknown; reason?: unknown };
  try {
    body = (await req.json()) as typeof body;
  } catch {
    return jsonError("Invalid JSON", 400, "bad_request");
  }
  if (typeof body.engaged !== "boolean" || body.confirm !== (body.engaged ? "ENGAGE" : "RELEASE")) {
    return jsonError('Send { engaged, confirm: "ENGAGE" | "RELEASE" }.', 400, "bad_request");
  }
  const reason = typeof body.reason === "string" ? body.reason.trim().slice(0, 200) || null : null;
  const r = await setKillSwitch(g.deps, g.session, body.engaged, reason);
  if (!r.ok) return failureResponse(r);
  return NextResponse.json(r, noStore);
}
