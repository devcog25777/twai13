import { describe, expect, it, vi } from "vitest";
import type { LiveOrderRow } from "@/lib/brokers/angel-orders";
import { DEFAULT_LIMITS } from "@/lib/live/risk";
import { cancelLiveOrder, parseOrderInput, placeLiveOrder, previewLiveOrder, setKillSwitch, type LiveBroker, type LiveDeps } from "@/lib/live/service";
import { NonceUsedError, type AuditEntry, type LiveStore } from "@/lib/live/store";

const session = { accessToken: "jwt", userId: "A123", userName: "Asha", expiresAt: Date.now() + 3600_000 };
const input = { exchange: "NSE", symbol: "sbin", side: "BUY", orderType: "LIMIT", product: "DELIVERY", quantity: 10, price: 800 };

function mockStore(over: Partial<LiveStore> = {}) {
  const audit: AuditEntry[] = [];
  const nonces = new Set<string>();
  let engaged = false;
  const store: LiveStore = {
    insertAudit: vi.fn(async (e: AuditEntry) => {
      if (e.confirmNonce) {
        if (nonces.has(e.confirmNonce)) throw new NonceUsedError();
        nonces.add(e.confirmNonce);
      }
      audit.push(e);
      return audit.length;
    }),
    updateAudit: vi.fn(async (id, patch) => {
      Object.assign(audit[id - 1]!, patch);
    }),
    countPlacedSince: vi.fn(async () => audit.filter((a) => a.action === "place" && a.status !== "error").length),
    getKillSwitch: vi.fn(async () => ({ engaged, updatedAt: null, updatedBy: null, reason: null })),
    setKillSwitch: vi.fn(async (e: boolean, by: string, reason: string | null) => {
      engaged = e;
      return { engaged, updatedAt: "now", updatedBy: by, reason };
    }),
    recentAudit: vi.fn(async () => []),
    ...over,
  };
  return { store, audit };
}

function mockBroker(over: Partial<LiveBroker> = {}): LiveBroker {
  return {
    scrip: vi.fn(async (ex: string, sym: string) => (ex === "NSE" && sym === "SBIN" ? { tradingsymbol: "SBIN-EQ", symboltoken: "3045", lotSize: 1, tickSize: 0.05, name: "SBIN" } : null)),
    ltp: vi.fn(async () => 800),
    positions: vi.fn(async () => []),
    orderBook: vi.fn(async (): Promise<LiveOrderRow[]> => []),
    placeOrder: vi.fn(async () => ({ orderId: "OID1", uniqueOrderId: "U1", raw: { orderid: "OID1" } })),
    cancelOrder: vi.fn(async (_s, id: string) => ({ orderId: id, raw: { orderid: id } })),
    ...over,
  };
}

function deps(store: LiveStore, broker: LiveBroker, t = { now: 1_800_000_000_000 }): LiveDeps {
  return { store, broker, limits: DEFAULT_LIMITS, secret: "x".repeat(32), now: () => t.now };
}

describe("parseOrderInput", () => {
  it("accepts valid fields and defaults duration to DAY", () => {
    expect(parseOrderInput(input)).toMatchObject({ symbol: "SBIN", duration: "DAY", price: 800, triggerPrice: 0 });
  });
  it("rejects bad enums and numbers", () => {
    expect(parseOrderInput({ ...input, side: "HOLD" })).toBeNull();
    expect(parseOrderInput({ ...input, orderType: "SL" })).toBeNull();
    expect(parseOrderInput({ ...input, product: "CNC" })).toBeNull();
    expect(parseOrderInput({ ...input, price: -1 })).toBeNull();
    expect(parseOrderInput({ ...input, symbol: "<script>" })).toBeNull();
    expect(parseOrderInput(null)).toBeNull();
  });
});

describe("preview → place", () => {
  it("previews, then places exactly once with the echoed token", async () => {
    const { store, audit } = mockStore();
    const broker = mockBroker();
    const d = deps(store, broker);
    const p = await previewLiveOrder(d, session, input);
    expect(p.ok).toBe(true);
    if (!p.ok) return;
    expect(p.summary).toMatchObject({ tradingsymbol: "SBIN-EQ", quantity: 10, estimatedValue: 8000, account: { clientCode: "A123", name: "Asha" } });
    expect(p.expiresAt - 1_800_000_000_000).toBe(60_000);

    const r = await placeLiveOrder(d, session, input, p.token);
    expect(r).toMatchObject({ ok: true, orderId: "OID1" });
    expect(broker.placeOrder).toHaveBeenCalledTimes(1);
    expect(audit.map((a) => `${a.action}:${a.status}`)).toEqual(["preview:ok", "place:ok"]);
    expect(audit[1]!.orderId).toBe("OID1");

    const again = await placeLiveOrder(d, session, input, p.token);
    expect(again).toMatchObject({ ok: false, code: "confirmation_used", status: 409 });
    expect(broker.placeOrder).toHaveBeenCalledTimes(1);
  });

  it("rejects a token for different fields and never calls the broker", async () => {
    const { store, audit } = mockStore();
    const broker = mockBroker();
    const d = deps(store, broker);
    const p = await previewLiveOrder(d, session, input);
    if (!p.ok) throw new Error("preview failed");
    const r = await placeLiveOrder(d, session, { ...input, quantity: 11 }, p.token);
    expect(r).toMatchObject({ ok: false, status: 409, code: "confirmation_mismatch" });
    expect(broker.placeOrder).not.toHaveBeenCalled();
    expect(audit.at(-1)).toMatchObject({ action: "reject", message: "confirmation_mismatch" });
  });

  it("rejects an expired token", async () => {
    const t = { now: 1_800_000_000_000 };
    const { store } = mockStore();
    const broker = mockBroker();
    const d = deps(store, broker, t);
    const p = await previewLiveOrder(d, session, input);
    if (!p.ok) throw new Error("preview failed");
    t.now += 61_000;
    expect(await placeLiveOrder(d, session, input, p.token)).toMatchObject({ ok: false, status: 410, code: "confirmation_expired" });
    expect(broker.placeOrder).not.toHaveBeenCalled();
  });

  it("fails closed when the audit write fails: no token, no order", async () => {
    const { store } = mockStore({ insertAudit: vi.fn(async () => { throw new Error("db down"); }) });
    const broker = mockBroker();
    expect(await previewLiveOrder(deps(store, broker), session, input)).toMatchObject({ ok: false, status: 503, code: "audit_unavailable" });
  });

  it("fails closed on place when the pending audit row cannot be written", async () => {
    const ok = mockStore();
    const broker = mockBroker();
    const p = await previewLiveOrder(deps(ok.store, broker), session, input);
    if (!p.ok) throw new Error("preview failed");
    const down = mockStore({ insertAudit: vi.fn(async () => { throw new Error("db down"); }) });
    expect(await placeLiveOrder(deps(down.store, broker), session, input, p.token)).toMatchObject({ ok: false, code: "audit_unavailable" });
    expect(broker.placeOrder).not.toHaveBeenCalled();
  });

  it("fails closed when the kill switch cannot be read", async () => {
    const { store } = mockStore({ getKillSwitch: vi.fn(async () => { throw new Error("db down"); }) });
    expect(await previewLiveOrder(deps(store, mockBroker()), session, input)).toMatchObject({ ok: false, status: 423, code: "kill_switch" });
  });

  it("blocks preview and place while the kill switch is engaged", async () => {
    const { store } = mockStore();
    const broker = mockBroker();
    const d = deps(store, broker);
    const p = await previewLiveOrder(d, session, input);
    if (!p.ok) throw new Error("preview failed");
    await store.setKillSwitch(true, "A123", null);
    expect(await previewLiveOrder(d, session, input)).toMatchObject({ code: "kill_switch" });
    expect(await placeLiveOrder(d, session, input, p.token)).toMatchObject({ code: "kill_switch" });
    expect(broker.placeOrder).not.toHaveBeenCalled();
  });

  it("returns the risk result when a limit fails", async () => {
    const { store, audit } = mockStore();
    const r = await previewLiveOrder(deps(store, mockBroker()), session, { ...input, quantity: 40 });
    expect(r).toMatchObject({ ok: false, status: 422, code: "risk_rejected" });
    expect(!r.ok && r.risk?.checks.find((c) => c.id === "order_value")?.ok).toBe(false);
    expect(audit[0]).toMatchObject({ action: "preview", status: "rejected" });
  });

  it("rejects unknown instruments", async () => {
    const { store } = mockStore();
    expect(await previewLiveOrder(deps(store, mockBroker()), session, { ...input, symbol: "NOPE" })).toMatchObject({ status: 400, code: "unknown_instrument" });
  });

  it("fails closed when positions cannot be read", async () => {
    const { store } = mockStore();
    const broker = mockBroker({ positions: vi.fn(async () => { throw new Error("timeout"); }) });
    expect(await previewLiveOrder(deps(store, broker), session, input)).toMatchObject({ ok: false, code: "broker_unavailable" });
  });

  it("records a broker rejection on the audit row", async () => {
    const { store, audit } = mockStore();
    const broker = mockBroker({ placeOrder: vi.fn(async () => { throw Object.assign(new Error("Insufficient funds"), { status: 502, code: "AB4008" }); }) });
    const d = deps(store, broker);
    const p = await previewLiveOrder(d, session, input);
    if (!p.ok) throw new Error("preview failed");
    expect(await placeLiveOrder(d, session, input, p.token)).toMatchObject({ ok: false, code: "AB4008" });
    expect(audit.at(-1)).toMatchObject({ action: "place", status: "error", message: "Insufficient funds" });
  });
});

describe("cancel and kill switch", () => {
  it("does not send a cancel when the audit write fails", async () => {
    const { store } = mockStore({ insertAudit: vi.fn(async () => { throw new Error("db down"); }) });
    const broker = mockBroker();
    expect(await cancelLiveOrder(deps(store, broker), session, "123", "NORMAL")).toMatchObject({ ok: false, code: "audit_unavailable" });
    expect(broker.cancelOrder).not.toHaveBeenCalled();
  });

  it("engaging cancels every open order and is audited", async () => {
    const { store, audit } = mockStore();
    const rows = [
      { orderId: "1", variety: "NORMAL", cancellable: true },
      { orderId: "2", variety: "STOPLOSS", cancellable: true },
      { orderId: "3", variety: "NORMAL", cancellable: false },
    ] as LiveOrderRow[];
    const broker = mockBroker({ orderBook: vi.fn(async () => rows) });
    const r = await setKillSwitch(deps(store, broker), session, true, "test");
    expect(r).toMatchObject({ ok: true, cancelled: ["1", "2"], failed: [] });
    expect(broker.cancelOrder).toHaveBeenCalledWith(session, "2", "STOPLOSS");
    expect(audit.map((a) => a.action)).toEqual(["kill_switch", "cancel", "cancel"]);
  });

  it("releasing cancels nothing", async () => {
    const { store } = mockStore();
    const broker = mockBroker();
    expect(await setKillSwitch(deps(store, broker), session, false, null)).toMatchObject({ ok: true, cancelled: [] });
    expect(broker.orderBook).not.toHaveBeenCalled();
  });

  it("reports when the kill switch cannot be saved", async () => {
    const { store } = mockStore({ setKillSwitch: vi.fn(async () => { throw new Error("db down"); }) });
    expect(await setKillSwitch(deps(store, mockBroker()), session, true, null)).toMatchObject({ ok: false, code: "db_unavailable" });
  });
});
