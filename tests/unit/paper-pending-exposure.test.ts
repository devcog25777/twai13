import { describe, expect, it } from "vitest";
import { committedExposure, createPaperState, pendingBuyNotional, submitOrder, valuePortfolio } from "@/lib/paper/engine";

const NOW = 1_800_000_000_000;
const live = (price: number, ts = NOW) => ({ price, ts });
// Position cap 50k, order cap 25k (defaults); plenty of cash so the cash check never decides.
const book = () => ({ ...createPaperState(1_000_000), feeBps: 0, slippageBps: 0 });

describe("open buy orders count toward the position limit and exposure", () => {
  it("rejects a buy when resting buys on the same symbol would push the position over the cap", () => {
    let s = submitOrder(book(), { id: "L1", symbol: "X", side: "buy", type: "limit", qty: 200, limitPrice: 100 }, live(110), NOW); // 20k resting
    s = submitOrder(s, { id: "L2", symbol: "X", side: "buy", type: "limit", qty: 200, limitPrice: 100 }, live(110), NOW); // 40k resting
    expect(s.orders.filter((o) => o.status === "open")).toHaveLength(2);
    s = submitOrder(s, { id: "M", symbol: "X", side: "buy", type: "market", qty: 100 }, live(110), NOW); // +11k → 51k
    expect(s.orders[0]!.status).toBe("rejected");
    expect(s.orders[0]!.reason).toMatch(/open buy orders/);
  });

  it("counts held quantity plus resting buys plus the new order", () => {
    let s = submitOrder(book(), { id: "B", symbol: "X", side: "buy", type: "market", qty: 200 }, live(100), NOW); // 20k held
    s = submitOrder(s, { id: "L", symbol: "X", side: "buy", type: "limit", qty: 200, limitPrice: 90 }, live(100), NOW); // +18k resting
    expect(s.orders[0]!.status).toBe("open");
    const ok = submitOrder(s, { id: "OK", symbol: "X", side: "buy", type: "market", qty: 110 }, live(100), NOW); // 49k
    expect(ok.orders[0]!.status).toBe("filled");
    const no = submitOrder(s, { id: "NO", symbol: "X", side: "buy", type: "market", qty: 130 }, live(100), NOW); // 51k
    expect(no.orders[0]!.status).toBe("rejected");
  });

  it("values resting buys at their own limit, so a cheaper new order can't hide them", () => {
    let s = submitOrder(book(), { id: "L1", symbol: "X", side: "buy", type: "limit", qty: 160, limitPrice: 150 }, live(160), NOW); // 24k
    s = submitOrder(s, { id: "L2", symbol: "X", side: "buy", type: "limit", qty: 160, limitPrice: 150 }, live(160), NOW); // 48k
    s = submitOrder(s, { id: "L3", symbol: "X", side: "buy", type: "limit", qty: 100, limitPrice: 50 }, live(160), NOW); // +5k → 53k
    expect(s.orders[0]!.status).toBe("rejected");
    expect(s.orders[0]!.reason).toMatch(/open buy orders/);
  });

  it("frees the room again once the resting buy is cancelled", () => {
    let s = submitOrder(book(), { id: "L", symbol: "X", side: "buy", type: "limit", qty: 240, limitPrice: 100 }, live(110), NOW); // 24k
    s = submitOrder(s, { id: "L2", symbol: "X", side: "buy", type: "limit", qty: 240, limitPrice: 100 }, live(110), NOW); // 48k
    const blocked = submitOrder(s, { id: "M", symbol: "X", side: "buy", type: "market", qty: 50 }, live(110), NOW);
    expect(blocked.orders[0]!.status).toBe("rejected");
    s = { ...s, orders: s.orders.map((o) => (o.id === "L2" ? { ...o, status: "cancelled" as const } : o)) };
    const allowed = submitOrder(s, { id: "M", symbol: "X", side: "buy", type: "market", qty: 50 }, live(110), NOW);
    expect(allowed.orders[0]!.status).toBe("filled");
  });

  it("does not let resting buys on another symbol block this one", () => {
    let s = submitOrder(book(), { id: "L", symbol: "Y", side: "buy", type: "limit", qty: 240, limitPrice: 100 }, live(110), NOW);
    s = submitOrder(s, { id: "M", symbol: "X", side: "buy", type: "market", qty: 200 }, live(100), NOW);
    expect(s.orders[0]!.status).toBe("filled");
  });

  it("reports open-buy notional in valuation and committed exposure", () => {
    let s = submitOrder(book(), { id: "B", symbol: "X", side: "buy", type: "market", qty: 10 }, live(100), NOW);
    s = submitOrder(s, { id: "L", symbol: "Y", side: "buy", type: "limit", qty: 5, limitPrice: 50 }, live(60), NOW);
    s = submitOrder(s, { id: "S", symbol: "Z", side: "buy", type: "stop", qty: 2, stopPrice: 200 }, live(150), NOW);
    expect(pendingBuyNotional(s)).toBe(250 + 400);
    expect(pendingBuyNotional(s, "Y")).toBe(250);
    expect(committedExposure(s, { X: 110 })).toBe(1100 + 650);
    const v = valuePortfolio(s, { X: live(110) }, NOW);
    expect(v.grossExposure).toBe(1100);
    expect(v.openBuyNotional).toBe(650);
    expect(v.committedExposure).toBe(1750);
  });
});
