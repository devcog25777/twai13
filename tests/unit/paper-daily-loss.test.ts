import { describe, expect, it } from "vitest";
import { createPaperState, dayKey, isRiskIncreasing, submitOrder } from "@/lib/paper/engine";

const NOW = 1_800_000_000_000;
const live = (price: number, ts = NOW) => ({ price, ts });

/** A book holding 10 X @ 100 that has already lost past the daily limit today. */
function lockedOut() {
  const base = { ...createPaperState(100_000), feeBps: 0, slippageBps: 0 };
  const s = submitOrder(base, { id: "B", symbol: "X", side: "buy", type: "market", qty: 10 }, live(100), NOW);
  return { ...s, dailyRealized: { [dayKey(NOW)]: -(s.limits.maxDailyLoss + 1) } };
}

describe("daily loss limit never blocks exits", () => {
  it("still blocks new buys once the limit is hit", () => {
    const s = submitOrder(lockedOut(), { id: "N", symbol: "Y", side: "buy", type: "market", qty: 1 }, live(10), NOW);
    expect(s.orders[0]!.status).toBe("rejected");
    expect(s.orders[0]!.reason).toMatch(/Daily loss limit/);
  });

  it("allows a market sell (exit) after the limit is hit", () => {
    const s = submitOrder(lockedOut(), { id: "S", symbol: "X", side: "sell", type: "market", qty: 10 }, live(90), NOW);
    expect(s.orders[0]!.status).toBe("filled");
    expect(s.positions.X!.qty).toBe(0);
  });

  it("allows a partial (reducing) sell, a protective stop and a limit sell after the limit is hit", () => {
    let s = submitOrder(lockedOut(), { id: "P", symbol: "X", side: "sell", type: "market", qty: 4 }, live(95), NOW);
    expect(s.orders[0]!.status).toBe("filled");
    s = submitOrder(s, { id: "ST", symbol: "X", side: "sell", type: "stop", qty: 3, stopPrice: 80 }, live(95), NOW);
    expect(s.orders[0]!.status).toBe("open");
    s = submitOrder(s, { id: "LS", symbol: "X", side: "sell", type: "limit", qty: 3, limitPrice: 120 }, live(95), NOW);
    expect(s.orders[0]!.status).toBe("open");
  });

  it("still refuses to sell more than held after the limit is hit", () => {
    const s = submitOrder(lockedOut(), { id: "S", symbol: "X", side: "sell", type: "market", qty: 11 }, live(90), NOW);
    expect(s.orders[0]!.reason).toMatch(/no shorting/);
  });

  it("classifies buys as risk-increasing and sells as reducing", () => {
    expect(isRiskIncreasing({ side: "buy" })).toBe(true);
    expect(isRiskIncreasing({ side: "sell" })).toBe(false);
  });
});
