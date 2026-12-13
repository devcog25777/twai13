import { cookies } from "next/headers";
import { NextResponse } from "next/server";
import { angel } from "@/lib/brokers/angel";
import { ANGEL_COOKIE, clearBrokerCookieHeaders, unsealSession } from "@/lib/brokers/session";

export const dynamic = "force-dynamic";

export async function POST() {
  const jar = await cookies();
  const session = unsealSession(jar.get(ANGEL_COOKIE)?.value, ANGEL_COOKIE);
  if (session) await angel.logout(session);
  const res = NextResponse.json({ ok: true }, { headers: { "Cache-Control": "no-store" } });
  for (const h of clearBrokerCookieHeaders(ANGEL_COOKIE)) res.headers.append("Set-Cookie", h);
  return res;
}
