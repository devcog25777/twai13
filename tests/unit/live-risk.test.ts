import { describe, expect, it } from "vitest";
import type { LiveOrder, LivePosition } from "@/lib/brokers/angel-orders";
import { checkRisk, DEFAULT_LIMITS, isExitOrder, limitsFromEnv, type RiskContext } from "@/lib/live/risk";
import { canonicalOrder, signConfirmation, verifyConfirmation } from "@/lib/live/confirm";
import { clientAllowed, istDayStart, liveConfig, liveDisabledMessage } from "@/lib/live/config";
import { liveBroker } from "@/lib/mode";

const order = (p: Partial<LiveOrder> = {}): LiveOrder => ({
  exchange: "NSE", tradingsymbol: "SBIN-EQ", symboltoken: "3045", side: "BUY", orderType: "LIMIT",
  product: "DELIVERY", duration: "DAY", quantity: 10, price: 800, triggerPrice: 0, ...p,
});
const pos = (p: Partial<LivePosition> = {}): LivePosition => ({
  exchange: "NSE", symboltoken: "3045", tradingsymbol: "SBIN-EQ", product: "DELIVERY", netQty: 0, buyQty: 0, sellQty: 0,
  buyAmount: 0, sellAmount: 0, avgPrice: 0, ltp: 800, pnl: 0, ...p,
});
const ctx = (p: Partial<RiskContext> = {}): RiskContext => ({ ltp: 800, lotSize: 1, tickSize: 0.05, positions: [], ordersToday: 0, ...p });
const failed = (r: ReturnType<typeof checkRisk>) => r.checks.filter((c) => !c.ok).map((c) => c.id);

describe("live risk limits", () => {
  it("reads env with safe defaults", () => {
    expect(limitsFromEnv({})).toEqual(DEFAULT_LIMITS);
    expect(limitsFromEnv({ LIVE_MAX_ORDER_VALUE_INR: "abc", LIVE_MAX_DAILY_LOSS_INR: "-5", LIVE_MAX_ORDERS_PER_DAY: "0" })).toEqual(DEFAULT_LIMITS);
    const l = limitsFromEnv({ LIVE_MAX_ORDER_VALUE_INR: "10000", LIVE_ALLOWED_EXCHANGES: "nse, mcx, XYZ", LIVE_ALLOWED_PRODUCTS: "INTRADAY" });
    expect(l.maxOrderValue).toBe(10000);
    expect(l.allowedExchanges).toEqual(["NSE", "MCX"]);
    expect(l.allowedProducts).toEqual(["INTRADAY"]);
    expect(DEFAULT_LIMITS).toMatchObject({ maxOrderValue: 25000, maxPositionValue: 100000, maxDailyLoss: 5000, maxOrdersPerDay: 50 });
  });

  it("passes a small limit order", () => {
    const r = checkRisk(order(), ctx(), DEFAULT_LIMITS);
    expect(r.ok).toBe(true);
    expect(r.estimatedValue).toBe(8000);
  });

  it("blocks order value above the max", () => {
    expect(failed(checkRisk(order({ quantity: 40 }), ctx(), DEFAULT_LIMITS))).toContain("order_value");
  });

  it("blocks position value above the max after the order", () => {
    const r = checkRisk(order({ quantity: 20 }), ctx({ positions: [pos({ netQty: 110 })] }), DEFAULT_LIMITS);
    expect(failed(r)).toEqual(["position_value"]);
  });

  it("daily loss blocks new buys but never exits", () => {
    const losing = [pos({ netQty: 50, pnl: -6000 })];
    expect(failed(checkRisk(order(), ctx({ positions: losing }), DEFAULT_LIMITS))).toContain("daily_loss");
    const exit = checkRisk(order({ side: "SELL", quantity: 50, orderType: "MARKET", price: 0 }), ctx({ positions: losing }), DEFAULT_LIMITS);
    expect(exit.isExit).toBe(true);
    expect(exit.ok).toBe(true);
    expect(exit.checks.find((c) => c.id === "daily_loss")?.skipped).toBe(true);
  });

  it("blocks new positions when today's P&L is unknown", () => {
    expect(failed(checkRisk(order(), ctx({ positions: [pos({ netQty: 5, pnl: null })] }), DEFAULT_LIMITS))).toContain("daily_loss");
  });

  it("limits orders per day for new positions", () => {
    expect(failed(checkRisk(order(), ctx({ ordersToday: 50 }), DEFAULT_LIMITS))).toEqual(["orders_per_day"]);
  });

  it("enforces allowed exchanges and products even on exits", () => {
    const r = checkRisk(order({ exchange: "MCX", product: "CARRYFORWARD", side: "SELL" }), ctx({ positions: [pos({ exchange: "MCX", product: "CARRYFORWARD", netQty: 10 })] }), DEFAULT_LIMITS);
    expect(r.isExit).toBe(true);
    expect(failed(r)).toEqual(["exchange", "product"]);
  });

  it("checks quantity sanity: positive integer, max, lot size", () => {
    expect(failed(checkRisk(order({ quantity: 0 }), ctx(), DEFAULT_LIMITS))).toContain("quantity");
    expect(failed(checkRisk(order({ quantity: 2.5 }), ctx(), DEFAULT_LIMITS))).toContain("quantity");
    expect(failed(checkRisk(order({ quantity: 20000, price: 1 }), ctx({ ltp: 1 }), DEFAULT_LIMITS))).toContain("quantity");
    expect(failed(checkRisk(order({ quantity: 15 }), ctx({ lotSize: 10 }), DEFAULT_LIMITS))).toContain("quantity");
  });

  it("checks price: tick size, distance from last price, missing quote", () => {
    expect(failed(checkRisk(order({ price: 800.03 }), ctx(), DEFAULT_LIMITS))).toContain("price");
    expect(failed(checkRisk(order({ price: 1000 }), ctx(), DEFAULT_LIMITS))).toContain("price");
    expect(failed(checkRisk(order({ orderType: "MARKET", price: 0 }), ctx({ ltp: null }), DEFAULT_LIMITS))).toEqual(expect.arrayContaining(["price", "order_value"]));
    expect(failed(checkRisk(order({ orderType: "STOPLOSS_MARKET", price: 0, triggerPrice: 0 }), ctx(), DEFAULT_LIMITS))).toContain("price");
  });

  it("an exit must not exceed the position (else it is a new short)", () => {
    expect(isExitOrder(order({ side: "SELL", quantity: 5 }), [pos({ netQty: 5 })])).toBe(true);
    expect(isExitOrder(order({ side: "SELL", quantity: 6 }), [pos({ netQty: 5 })])).toBe(false);
    expect(isExitOrder(order({ side: "BUY", quantity: 5 }), [pos({ netQty: -5 })])).toBe(true);
    expect(isExitOrder(order({ side: "SELL", quantity: 5, product: "INTRADAY" }), [pos({ netQty: 5 })])).toBe(false);
  });
});

describe("confirmation token", () => {
  const secret = "s".repeat(32);
  const now = 1_800_000_000_000;
  it("verifies the exact order within 60 s", () => {
    const { token, nonce } = signConfirmation(order(), "A1", now, secret);
    expect(verifyConfirmation(token, order(), "A1", now + 59_000, secret)).toEqual({ ok: true, nonce });
  });
  it("rejects any changed field, another client, expiry and garbage", () => {
    const { token } = signConfirmation(order(), "A1", now, secret);
    expect(verifyConfirmation(token, order({ quantity: 11 }), "A1", now, secret)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifyConfirmation(token, order({ price: 800.05 }), "A1", now, secret)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifyConfirmation(token, order({ side: "SELL" }), "A1", now, secret)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifyConfirmation(token, order(), "B2", now, secret)).toEqual({ ok: false, reason: "mismatch" });
    expect(verifyConfirmation(token, order(), "A1", now, "x".repeat(32))).toEqual({ ok: false, reason: "mismatch" });
    expect(verifyConfirmation(token, order(), "A1", now + 61_000, secret)).toEqual({ ok: false, reason: "expired" });
    expect(verifyConfirmation("nope", order(), "A1", now, secret)).toEqual({ ok: false, reason: "malformed" });
    expect(verifyConfirmation(undefined, order(), "A1", now, secret)).toEqual({ ok: false, reason: "malformed" });
  });
  it("cannot be extended by editing the expiry", () => {
    const { token } = signConfirmation(order(), "A1", now, secret);
    const forged = token.replace(/^v1\.\d+/, `v1.${now + 3_600_000}`);
    expect(verifyConfirmation(forged, order(), "A1", now + 120_000, secret).ok).toBe(false);
  });
  it("canonical form is stable", () => {
    expect(canonicalOrder(order())).toBe(canonicalOrder({ ...order(), price: 800.0 }));
  });
});

describe("live config", () => {
  it("fails closed until every requirement is set", () => {
    expect(liveConfig({}).enabled).toBe(false);
    expect(liveConfig({}).missing).toEqual(["ANGEL_API_KEY", "SESSION_SECRET", "DATABASE_URL", "ANGEL_ENABLE_LIVE_ORDERS=true"]);
    const almost = { ANGEL_API_KEY: "k", SESSION_SECRET: "s", DATABASE_URL: "postgres://x", ANGEL_ENABLE_LIVE_ORDERS: "TRUE" };
    expect(liveConfig(almost).enabled).toBe(false);
    expect(liveConfig({ ...almost, ANGEL_ENABLE_LIVE_ORDERS: "true" }).enabled).toBe(true);
    expect(liveConfig({ ...almost, ANGEL_ENABLE_LIVE_ORDERS: "true", DATABASE_URL: " " }).enabled).toBe(false);
  });
  it("explains what is missing by name", () => {
    expect(liveDisabledMessage(liveConfig({ ANGEL_API_KEY: "k", SESSION_SECRET: "s" }))).toContain("DATABASE_URL, ANGEL_ENABLE_LIVE_ORDERS=true");
  });
  it("allow-lists clients when configured", () => {
    const cfg = liveConfig({ LIVE_ALLOWED_CLIENT_CODES: "a123, B456" });
    expect(clientAllowed(cfg, "A123")).toBe(true);
    expect(clientAllowed(cfg, "C789")).toBe(false);
    expect(clientAllowed(liveConfig({}), "ANY")).toBe(true);
  });
  it("finds the IST day start", () => {
    // 2026-12-13 02:00 IST = 2026-12-12 20:30 UTC
    expect(istDayStart(Date.UTC(2026, 11, 12, 20, 30)).getTime()).toBe(Date.UTC(2026, 11, 12, 18, 30));
  });
});

describe("mode badge broker", () => {
  it("names Angel One only when connected and live is enabled", () => {
    expect(liveBroker({ angel: { connected: true, liveOrdersEnabled: true }, kite: { connected: true, liveOrdersEnabled: true } })).toBe("angel");
    // Kite has no confirmation / risk limits / kill switch / audit log: never LIVE.
    expect(liveBroker({ angel: { connected: true, liveOrdersEnabled: false }, kite: { connected: true, liveOrdersEnabled: true } })).toBeNull();
    expect(liveBroker({ angel: { connected: false, liveOrdersEnabled: true } })).toBeNull();
    expect(liveBroker(null)).toBeNull();
  });
});
