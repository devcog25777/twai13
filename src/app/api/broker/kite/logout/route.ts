import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { kite } from "@/lib/brokers/kite";
import { KITE_COOKIE, clearBrokerCookieHeaders, unsealSession } from "@/lib/brokers/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const jar = await cookies();
  const session = unsealSession(jar.get(KITE_COOKIE)?.value, KITE_COOKIE);
  if (session) await kite.logout(session);
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  for (const h of clearBrokerCookieHeaders(KITE_COOKIE)) res.headers.append("Set-Cookie", h);
  return res;
}
