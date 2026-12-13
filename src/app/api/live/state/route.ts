import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { angel } from "@/lib/brokers/angel";
import { ANGEL_COOKIE, unsealSession } from "@/lib/brokers/session";
import { clientAllowed, liveConfig, liveDisabledMessage } from "@/lib/live/config";
import { limitsFromEnv } from "@/lib/live/risk";
import type { KillSwitchState } from "@/lib/live/store";
import { postgresStore } from "@/lib/live/store-postgres";

export const dynamic = "force-dynamic";

/** Live trading readiness for the UI. Names of missing env vars only, never values. */
export async function GET() {
  const cfg = liveConfig();
  const jar = await cookies();
  const session = angel.isConfigured() ? unsealSession(jar.get(ANGEL_COOKIE)?.value, ANGEL_COOKIE) : null;
  let killSwitch: KillSwitchState | null = null;
  let dbError: string | null = null;
  if (cfg.enabled) {
    try {
      killSwitch = await postgresStore.getKillSwitch();
    } catch (e) {
      console.error(`[live/state] kill switch read failed: ${(e as Error)?.name ?? "Error"}`);
      dbError = "Database unreachable: the kill switch and audit log can't be read, so live orders stay blocked.";
    }
  }
  return NextResponse.json(
    {
      enabled: cfg.enabled,
      // Live is available only when the flag is on AND the kill switch / audit DB answers.
      available: cfg.enabled && killSwitch !== null && dbError === null,
      missing: cfg.missing,
      message: cfg.enabled ? null : liveDisabledMessage(cfg),
      angel: {
        configured: angel.isConfigured(),
        connected: Boolean(session),
        clientCode: session?.userId ?? null,
        userName: session?.userName ?? null,
        allowed: session ? clientAllowed(cfg, session.userId) : null,
      },
      killSwitch,
      dbError,
      limits: limitsFromEnv(),
    },
    { headers: { "Cache-Control": "no-store" } },
  );
}
