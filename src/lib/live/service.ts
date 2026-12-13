/**
 * Live order orchestration: preview → confirm → place, cancel, kill switch.
 * Pure of framework and I/O: the broker, the store and the clock are injected,
 * so every fail-closed path is unit-tested with mocks (tests/unit/live-service.test.ts).
 *
 * Order of operations on place:
 *   1. validate input, resolve the instrument      → 400
 *   2. verify the confirmation token               → 409 mismatch / 410 expired
 *   3. kill switch (store read failure = engaged)  → 423
 *   4. fresh risk check                            → 422
 *   5. write the audit row, claiming the nonce     → 503 if the write fails, 409 if reused
 *   6. send to Angel One, record the outcome
 */
import {
  ANGEL_DURATIONS,
  ANGEL_EXCHANGES,
  ANGEL_ORDER_TYPES,
  ANGEL_PRODUCTS,
  type AngelVariety,
  type LiveOrder,
  type LiveOrderRow,
  type LivePosition,
  type Side,
} from "@/lib/brokers/angel-orders";
import type { BrokerSession } from "@/lib/brokers/types";
import { istDayStart } from "./config";
import { signConfirmation, verifyConfirmation } from "./confirm";
import { checkRisk, type RiskLimits, type RiskResult } from "./risk";
import { NonceUsedError, type KillSwitchState, type LiveStore } from "./store";

export interface ScripInfo {
  tradingsymbol: string;
  symboltoken: string;
  lotSize: number;
  tickSize: number;
  name: string;
}

export interface LiveBroker {
  scrip(exchange: string, symbol: string): Promise<ScripInfo | null>;
  ltp(session: BrokerSession, exchange: string, symbol: string): Promise<number | null>;
  positions(session: BrokerSession): Promise<LivePosition[]>;
  orderBook(session: BrokerSession): Promise<LiveOrderRow[]>;
  placeOrder(session: BrokerSession, order: LiveOrder, tag?: string): Promise<{ orderId: string; uniqueOrderId: string | null; raw: unknown }>;
  cancelOrder(session: BrokerSession, orderId: string, variety: AngelVariety): Promise<{ orderId: string; raw: unknown }>;
}

export interface LiveDeps {
  store: LiveStore;
  broker: LiveBroker;
  limits: RiskLimits;
  secret: string;
  now: () => number;
}

/** What the browser sends: a Kite-style symbol ("RELIANCE"), never a broker token. */
export interface LiveOrderInput {
  exchange: LiveOrder["exchange"];
  symbol: string;
  side: Side;
  orderType: LiveOrder["orderType"];
  product: LiveOrder["product"];
  duration: LiveOrder["duration"];
  quantity: number;
  price: number;
  triggerPrice: number;
}

export interface OrderSummary {
  exchange: string;
  symbol: string;
  tradingsymbol: string;
  name: string;
  side: Side;
  orderType: string;
  product: string;
  duration: string;
  quantity: number;
  price: number;
  triggerPrice: number;
  ltp: number | null;
  estimatedValue: number | null;
  account: { clientCode: string; name: string };
}

export type Failure = { ok: false; status: number; code: string; message: string; risk?: RiskResult };

const fail = (status: number, code: string, message: string, risk?: RiskResult): Failure => ({ ok: false, status, code, message, risk });

const isOneOf = <T extends string>(v: unknown, set: readonly T[]): v is T => typeof v === "string" && (set as readonly string[]).includes(v);

/** Validate the browser's order fields. Returns null when anything is off. */
export function parseOrderInput(raw: unknown): LiveOrderInput | null {
  if (!raw || typeof raw !== "object") return null;
  const b = raw as Record<string, unknown>;
  const symbol = typeof b.symbol === "string" ? b.symbol.trim().toUpperCase() : "";
  const quantity = Number(b.quantity);
  const price = b.price === undefined || b.price === null || b.price === "" ? 0 : Number(b.price);
  const triggerPrice = b.triggerPrice === undefined || b.triggerPrice === null || b.triggerPrice === "" ? 0 : Number(b.triggerPrice);
  const duration = b.duration === undefined ? "DAY" : b.duration;
  if (
    !isOneOf(b.exchange, ANGEL_EXCHANGES) ||
    !/^[A-Z0-9&\-_. ]{1,40}$/.test(symbol) ||
    !isOneOf(b.side, ["BUY", "SELL"] as const) ||
    !isOneOf(b.orderType, ANGEL_ORDER_TYPES) ||
    !isOneOf(b.product, ANGEL_PRODUCTS) ||
    !isOneOf(duration, ANGEL_DURATIONS) ||
    !Number.isFinite(quantity) ||
    !Number.isFinite(price) ||
    !Number.isFinite(triggerPrice) ||
    price < 0 ||
    triggerPrice < 0
  ) {
    return null;
  }
  return { exchange: b.exchange, symbol, side: b.side, orderType: b.orderType, product: b.product, duration, quantity, price, triggerPrice };
}

async function resolveOrder(deps: LiveDeps, input: LiveOrderInput): Promise<{ order: LiveOrder; scrip: ScripInfo } | Failure> {
  let scrip: ScripInfo | null;
  try {
    scrip = await deps.broker.scrip(input.exchange, input.symbol);
  } catch (e) {
    return fail(502, "instruments_unavailable", `Could not look up ${input.exchange}:${input.symbol}: ${(e as Error).message}`);
  }
  if (!scrip) return fail(400, "unknown_instrument", `${input.exchange}:${input.symbol} is not in Angel One's instrument list. Check the symbol (NSE cash symbols without "-EQ").`);
  const usesPrice = input.orderType === "LIMIT" || input.orderType === "STOPLOSS_LIMIT";
  const usesTrigger = input.orderType === "STOPLOSS_LIMIT" || input.orderType === "STOPLOSS_MARKET";
  return {
    scrip,
    order: {
      exchange: input.exchange,
      tradingsymbol: scrip.tradingsymbol,
      symboltoken: scrip.symboltoken,
      side: input.side,
      orderType: input.orderType,
      product: input.product,
      duration: input.duration,
      quantity: input.quantity,
      price: usesPrice ? input.price : 0,
      triggerPrice: usesTrigger ? input.triggerPrice : 0,
    },
  };
}

async function killSwitch(deps: LiveDeps): Promise<KillSwitchState> {
  try {
    return await deps.store.getKillSwitch();
  } catch {
    return { engaged: true, updatedAt: null, updatedBy: null, reason: "Kill switch state could not be read from the database: treating as engaged" };
  }
}

async function assess(deps: LiveDeps, session: BrokerSession, input: LiveOrderInput, order: LiveOrder, scrip: ScripInfo): Promise<{ risk: RiskResult; ltp: number | null } | Failure> {
  let positions: LivePosition[];
  let ltp: number | null;
  let ordersToday: number;
  try {
    [positions, ltp] = await Promise.all([deps.broker.positions(session), deps.broker.ltp(session, input.exchange, input.symbol)]);
  } catch (e) {
    return fail(502, "broker_unavailable", `Could not read positions or the last price from Angel One: ${(e as Error).message}`);
  }
  try {
    ordersToday = await deps.store.countPlacedSince(session.userId, istDayStart(deps.now()));
  } catch {
    return fail(503, "audit_unavailable", "The audit database is unreachable, so no live order can be checked or sent. Try again once DATABASE_URL is reachable.");
  }
  const risk = checkRisk(order, { ltp, lotSize: scrip.lotSize, tickSize: scrip.tickSize, positions, ordersToday }, deps.limits);
  return { risk, ltp };
}

function summary(session: BrokerSession, input: LiveOrderInput, order: LiveOrder, scrip: ScripInfo, ltp: number | null, risk: RiskResult): OrderSummary {
  return {
    exchange: order.exchange,
    symbol: input.symbol,
    tradingsymbol: order.tradingsymbol,
    name: scrip.name,
    side: order.side,
    orderType: order.orderType,
    product: order.product,
    duration: order.duration,
    quantity: order.quantity,
    price: order.price,
    triggerPrice: order.triggerPrice,
    ltp,
    estimatedValue: risk.estimatedValue,
    account: { clientCode: session.userId, name: session.userName },
  };
}

export async function previewLiveOrder(
  deps: LiveDeps,
  session: BrokerSession,
  raw: unknown,
): Promise<{ ok: true; summary: OrderSummary; risk: RiskResult; token: string; expiresAt: number } | Failure> {
  const input = parseOrderInput(raw);
  if (!input) return fail(400, "bad_request", "Check the order fields: exchange, symbol, side, type, product and a whole-number quantity.");
  const ks = await killSwitch(deps);
  if (ks.engaged) return fail(423, "kill_switch", `Kill switch is engaged${ks.reason ? ` (${ks.reason})` : ""}. Release it in Risk to place live orders.`);
  const resolved = await resolveOrder(deps, input);
  if ("ok" in resolved) return resolved;
  const { order, scrip } = resolved;
  const a = await assess(deps, session, input, order, scrip);
  if ("ok" in a) return a;
  const sum = summary(session, input, order, scrip, a.ltp, a.risk);
  try {
    await deps.store.insertAudit({ userId: session.userId, action: "preview", status: a.risk.ok ? "ok" : "rejected", request: { input, order }, risk: a.risk });
  } catch {
    return fail(503, "audit_unavailable", "The audit log could not be written, so this order cannot be confirmed. Nothing was sent.");
  }
  if (!a.risk.ok) return fail(422, "risk_rejected", a.risk.checks.filter((c) => !c.ok).map((c) => c.detail).join(" · "), a.risk);
  const signed = signConfirmation(order, session.userId, deps.now(), deps.secret);
  return { ok: true, summary: sum, risk: a.risk, token: signed.token, expiresAt: signed.expiresAt };
}

async function auditReject(deps: LiveDeps, session: BrokerSession, request: unknown, message: string, risk?: RiskResult) {
  try {
    await deps.store.insertAudit({ userId: session.userId, action: "reject", status: "rejected", request, risk: risk ?? null, message });
  } catch {
    /* the order is rejected either way */
  }
}

export async function placeLiveOrder(
  deps: LiveDeps,
  session: BrokerSession,
  raw: unknown,
  token: unknown,
): Promise<{ ok: true; orderId: string; uniqueOrderId: string | null; summary: OrderSummary; warning?: string } | Failure> {
  const input = parseOrderInput(raw);
  if (!input) return fail(400, "bad_request", "Check the order fields.");
  const resolved = await resolveOrder(deps, input);
  if ("ok" in resolved) return resolved;
  const { order, scrip } = resolved;

  const v = verifyConfirmation(token, order, session.userId, deps.now(), deps.secret);
  if (!v.ok) {
    const msg =
      v.reason === "expired"
        ? "The confirmation expired (60 s). Review the order again."
        : "The confirmation does not match this order. Review the order again; nothing was sent.";
    await auditReject(deps, session, { input, order }, `confirmation_${v.reason}`);
    return fail(v.reason === "expired" ? 410 : 409, `confirmation_${v.reason}`, msg);
  }

  const ks = await killSwitch(deps);
  if (ks.engaged) {
    await auditReject(deps, session, { input, order }, "kill_switch");
    return fail(423, "kill_switch", "Kill switch is engaged. Nothing was sent.");
  }

  const a = await assess(deps, session, input, order, scrip);
  if ("ok" in a) return a;
  if (!a.risk.ok) {
    await auditReject(deps, session, { input, order }, "risk_rejected", a.risk);
    return fail(422, "risk_rejected", a.risk.checks.filter((c) => !c.ok).map((c) => c.detail).join(" · "), a.risk);
  }

  let auditId: number;
  try {
    auditId = await deps.store.insertAudit({
      userId: session.userId,
      action: "place",
      status: "pending",
      request: { input, order },
      risk: a.risk,
      confirmNonce: v.nonce,
    });
  } catch (e) {
    if (e instanceof NonceUsedError) return fail(409, "confirmation_used", "This confirmation was already used. Review the order again to place another.");
    return fail(503, "audit_unavailable", "The audit log could not be written, so the order was not sent.");
  }

  const sum = summary(session, input, order, scrip, a.ltp, a.risk);
  try {
    const r = await deps.broker.placeOrder(session, order, `twai${auditId}`);
    let warning: string | undefined;
    try {
      await deps.store.updateAudit(auditId, { status: "ok", orderId: r.orderId, brokerResponse: r.raw });
    } catch {
      warning = "The order was sent, but its result could not be written to the audit log.";
    }
    return { ok: true, orderId: r.orderId, uniqueOrderId: r.uniqueOrderId, summary: sum, warning };
  } catch (e) {
    const err = e as Error & { status?: number; code?: string };
    try {
      await deps.store.updateAudit(auditId, { status: "error", message: err.message, brokerResponse: { error: err.message, code: err.code ?? null } });
    } catch {
      /* already failed */
    }
    return fail(err.status && err.status >= 400 ? err.status : 502, err.code ?? "broker_error", `Angel One rejected the order: ${err.message}`);
  }
}

export async function cancelLiveOrder(
  deps: LiveDeps,
  session: BrokerSession,
  orderId: unknown,
  variety: unknown,
): Promise<{ ok: true; orderId: string } | Failure> {
  if (typeof orderId !== "string" || !/^[A-Za-z0-9]{1,40}$/.test(orderId)) return fail(400, "bad_request", "Provide the order id to cancel.");
  const vty: AngelVariety = variety === "STOPLOSS" ? "STOPLOSS" : "NORMAL";
  let auditId: number;
  try {
    auditId = await deps.store.insertAudit({ userId: session.userId, action: "cancel", status: "pending", request: { orderId, variety: vty }, orderId });
  } catch {
    return fail(503, "audit_unavailable", "The audit log could not be written, so the cancel was not sent.");
  }
  try {
    const r = await deps.broker.cancelOrder(session, orderId, vty);
    await deps.store.updateAudit(auditId, { status: "ok", brokerResponse: r.raw }).catch(() => {});
    return { ok: true, orderId: r.orderId };
  } catch (e) {
    const err = e as Error & { status?: number; code?: string };
    await deps.store.updateAudit(auditId, { status: "error", message: err.message }).catch(() => {});
    return fail(err.status && err.status >= 400 ? err.status : 502, err.code ?? "broker_error", `Angel One could not cancel ${orderId}: ${err.message}`);
  }
}

export interface KillSwitchResult {
  ok: true;
  state: KillSwitchState;
  cancelled: string[];
  failed: { orderId: string; message: string }[];
  note: string | null;
}

/** Engage or release. Engaging also cancels every open order in the caller's Angel One account. */
export async function setKillSwitch(deps: LiveDeps, session: BrokerSession, engaged: boolean, reason: string | null): Promise<KillSwitchResult | Failure> {
  let state: KillSwitchState;
  try {
    state = await deps.store.setKillSwitch(engaged, session.userId, reason);
  } catch {
    return fail(503, "db_unavailable", "The kill switch could not be saved: the database is unreachable.");
  }
  let note: string | null = null;
  try {
    await deps.store.insertAudit({ userId: session.userId, action: "kill_switch", status: "ok", request: { engaged, reason } });
  } catch {
    note = "The change was saved but could not be added to the audit log.";
  }
  const cancelled: string[] = [];
  const failed: { orderId: string; message: string }[] = [];
  if (engaged) {
    let book: LiveOrderRow[] = [];
    try {
      book = await deps.broker.orderBook(session);
    } catch (e) {
      return { ok: true, state, cancelled, failed, note: `Kill switch engaged, but the order book could not be read (${(e as Error).message}). Cancel open orders in the Angel One app.` };
    }
    for (const o of book.filter((x) => x.cancellable)) {
      const r = await cancelLiveOrder(deps, session, o.orderId, o.variety);
      if (r.ok) cancelled.push(o.orderId);
      else failed.push({ orderId: o.orderId, message: r.message });
    }
  }
  return { ok: true, state, cancelled, failed, note };
}
