import { afterEach, describe, expect, it } from "vitest";
import { NextRequest } from "next/server";
import { liveConfig } from "@/lib/live/config";
import { kite, KITE_LIVE_SAFEGUARDS_WIRED } from "@/lib/brokers/kite";
import { POST as kiteOrderPost } from "@/app/api/broker/kite/orders/route";
import { liveAvailable, type LiveState } from "@/lib/store/live";
import { DEFAULT_LIMITS } from "@/lib/live/risk";

const base: LiveState = {
  enabled: true,
  missing: [],
  message: null,
  angel: { configured: true, connected: true, clientCode: "A1", userName: null, allowed: true },
  killSwitch: { engaged: false, updatedAt: null, updatedBy: null, reason: null },
  dbError: null,
  limits: DEFAULT_LIMITS,
};

afterEach(() => {
  delete process.env.KITE_ENABLE_LIVE_ORDERS;
  delete process.env.KITE_API_KEY;
  delete process.env.KITE_API_SECRET;
});

describe("live trading is off by default and only Angel One (with all four safeguards) can be live", () => {
  it("Angel One live is off with an empty environment and needs the exact flag", () => {
    expect(liveConfig({}).enabled).toBe(false);
    const env = { ANGEL_API_KEY: "k", SESSION_SECRET: "s", DATABASE_URL: "postgres://x" };
    expect(liveConfig(env).enabled).toBe(false);
    expect(liveConfig({ ...env, ANGEL_ENABLE_LIVE_ORDERS: "1" }).enabled).toBe(false);
    expect(liveConfig({ ...env, ANGEL_ENABLE_LIVE_ORDERS: "true" }).enabled).toBe(true);
    expect(liveConfig({ ANGEL_ENABLE_LIVE_ORDERS: "true", ANGEL_API_KEY: "k", SESSION_SECRET: "s" }).missing).toContain("DATABASE_URL");
  });

  it("Kite live orders cannot be switched on by env (no confirmation, limits, kill switch or audit)", async () => {
    process.env.KITE_ENABLE_LIVE_ORDERS = "true";
    process.env.KITE_API_KEY = "k";
    process.env.KITE_API_SECRET = "s";
    expect(KITE_LIVE_SAFEGUARDS_WIRED).toBe(false);
    expect(kite.liveOrdersEnabled()).toBe(false);
    const res = await kiteOrderPost(new NextRequest("https://twai.example/api/broker/kite/orders", { method: "POST", body: "{}" }));
    expect(res.status).toBe(403);
    expect((await res.json()).error.code).toBe("live_disabled");
  });

  it("the UI treats Live as available only when the flag is on and the kill switch DB answers", () => {
    expect(liveAvailable(null)).toBe(false);
    expect(liveAvailable({ ...base, enabled: false, killSwitch: null })).toBe(false);
    expect(liveAvailable({ ...base, killSwitch: null, dbError: "Database unreachable" })).toBe(false);
    expect(liveAvailable({ ...base, available: false })).toBe(false);
    expect(liveAvailable(base)).toBe(true);
  });
});
