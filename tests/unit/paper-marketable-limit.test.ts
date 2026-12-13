import { describe, expect, it } from "vitest";
import { createPaperState, isMarketable, marketableLimitFill, matchOnPrice, submitOrder } from "@/lib/paper/engine";

const NOW = 1_800_000_000_000;
const live = (price: number, ts = NOW) => ({ price, ts });
const book = (slippageBps = 0) => ({ ...createPaperState(100_000), feeBps: 10, slippageBps });

describe("marketable limit orders fill at the market price", () => {
  it("fills a buy limit above market at market, not at the limit", () => {
    const s = submitOrder(book(), { id: "1", symbol: "X", side: "buy", type: "limit", qty: 10, limitPrice: 120 }, live(100), NOW);
    expect(s.orders[0]!.status).toBe("filled");
    expect(s.orders[0]!.fillPrice).toBe(100);
    expect(s.positions.X!.avgPrice).toBe(100);
    expect(s.cash).toBeCloseTo(100_000 - 1000 - 1);
  });

  it("fills a buy limit exactly at market at market", () => {
    const s = submitOrder(book(), { id: "1", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 100 }, live(100), NOW);
    expect(s.orders[0]!.fillPrice).toBe(100);
  });

  it("fills a sell limit at or below market at market", () => {
    let s = submitOrder(book(), { id: "B", symbol: "X", side: "buy", type: "market", qty: 10 }, live(100), NOW);
    s = submitOrder(s, { id: "S", symbol: "X", side: "sell", type: "limit", qty: 5, limitPrice: 80 }, live(110), NOW);
    const sell = s.orders.find((o) => o.id === "S")!;
    expect(sell.status).toBe("filled");
    expect(sell.fillPrice).toBe(110);
    s = submitOrder(s, { id: "S2", symbol: "X", side: "sell", type: "limit", qty: 5, limitPrice: 110 }, live(110), NOW);
    expect(s.orders.find((o) => o.id === "S2")!.fillPrice).toBe(110);
  });

  it("applies slippage but never fills worse than the limit", () => {
    // 100 bps slippage on a 100 market = 101, inside a 120 limit.
    const a = submitOrder(book(100), { id: "1", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 120 }, live(100), NOW);
    expect(a.orders[0]!.fillPrice).toBeCloseTo(101);
    // Limit at market: slippage would push past it, so cap at the limit.
    const b = submitOrder(book(100), { id: "2", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 100 }, live(100), NOW);
    expect(b.orders[0]!.fillPrice).toBe(100);
    expect(marketableLimitFill({ side: "sell", limitPrice: 100 }, 100, 100)).toBe(100);
    expect(marketableLimitFill({ side: "sell", limitPrice: 90 }, 100, 100)).toBeCloseTo(99);
  });

  it("rests a non-marketable limit and fills it at the limit when price trades through", () => {
    let s = submitOrder(book(), { id: "L", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 90 }, live(100), NOW);
    expect(s.orders[0]!.status).toBe("open");
    s = matchOnPrice(s, "X", 89, NOW + 1);
    expect(s.orders[0]!.fillPrice).toBe(90);
  });

  it("rests a limit when there is no fresh price", () => {
    const s = submitOrder(book(), { id: "L", symbol: "X", side: "buy", type: "limit", qty: 1, limitPrice: 120 }, null, NOW);
    expect(s.orders[0]!.status).toBe("open");
  });

  it("isMarketable", () => {
    expect(isMarketable({ side: "buy", limitPrice: 101 }, 100)).toBe(true);
    expect(isMarketable({ side: "buy", limitPrice: 99 }, 100)).toBe(false);
    expect(isMarketable({ side: "sell", limitPrice: 99 }, 100)).toBe(true);
    expect(isMarketable({ side: "sell", limitPrice: 101 }, 100)).toBe(false);
  });
});
