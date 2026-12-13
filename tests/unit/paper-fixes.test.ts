import { describe, expect, it } from "vitest";
import { createPaperState, submitOrder, preTradeCheck, dayKey } from "@/lib/paper/engine";

const NOW = 1_800_000_000_000;
const live = (price: number, ts = NOW) => ({ price, ts });
const base = () => ({ ...createPaperState(100_000), feeBps: 10, slippageBps: 0 });

describe("daily loss limit never blocks exits", () => {
  it("allows a sell that closes a long after the limit is hit, but blocks new buys", () => {
    let s = submitOrder(base(), { id: "b", symbol: "X", side: "buy", type: "market", qty: 10 }, live(100), NOW);
    s = { ...s, dailyRealized: { [dayKey(NOW)]: -10_000 } };
    expect(preTradeCheck(s, { id: "b2", symbol: "X", side: "buy", type: "market", qty: 1 }, 100, NOW)).toMatch(/Daily loss/);
    const out = submitOrder(s, { id: "s", symbol: "X", side: "sell", type: "market", qty: 10 }, live(90), NOW);
    expect(out.orders[0]!.status).toBe("filled");
    expect(out.positions.X!.qty).toBe(0);
  });
});

describe("marketable limit orders fill at the market price", () => {
  it("buy limit above the market fills at the live price", () => {
    const s = submitOrder(base(), { id: "1", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 110 }, live(100), NOW);
    expect(s.orders[0]!.status).toBe("filled");
    expect(s.orders[0]!.fillPrice).toBe(100);
  });
  it("sell limit below the market fills at the live price", () => {
    let s = submitOrder(base(), { id: "b", symbol: "X", side: "buy", type: "market", qty: 1 }, live(100), NOW);
    s = submitOrder(s, { id: "2", symbol: "X", side: "sell", type: "limit", qty: 1, limitPrice: 95 }, live(100), NOW);
    expect(s.orders[0]!.fillPrice).toBe(100);
  });
  it("slippage never pushes a marketable limit past its limit", () => {
    const st = { ...base(), slippageBps: 100 };
    const s = submitOrder(st, { id: "1", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 100.5 }, live(100), NOW);
    expect(s.orders[0]!.fillPrice).toBeCloseTo(100.5);
  });
});

describe("position limit counts pending buys", () => {
  it("rejects a buy when resting buys plus the new order exceed the limit", () => {
    const st = { ...base(), limits: { maxOrderNotional: 25_000, maxPositionNotional: 30_000, maxDailyLoss: 2_500 } };
    let s = submitOrder(st, { id: "a", symbol: "X", side: "buy", type: "limit", qty: 200, limitPrice: 90 }, live(100), NOW);
    expect(s.orders[0]!.status).toBe("open");
    s = submitOrder(s, { id: "b", symbol: "X", side: "buy", type: "limit", qty: 200, limitPrice: 90 }, live(100), NOW);
    expect(s.orders[0]!.status).toBe("rejected");
    expect(s.orders[0]!.reason).toMatch(/Position would reach/);
  });
});
