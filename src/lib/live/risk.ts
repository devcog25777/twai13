/**
 * Server-side risk limits for live orders (pure, unit-tested).
 * Checked on every preview and again on every place, before anything reaches the broker.
 *
 * Exits (an order that only reduces an existing position in the same instrument and
 * product) skip the exposure limits (order value, position value, daily loss, orders
 * per day) so a limit can never trap you in a position. Every order, exit or not,
 * must still pass the exchange, product, quantity and price checks. The kill switch
 * is separate (see service.ts) and blocks everything new.
 */
import type { AngelExchange, AngelProduct, LiveOrder, LivePosition } from "@/lib/brokers/angel-orders";

export interface RiskLimits {
  maxOrderValue: number;
  maxPositionValue: number;
  maxDailyLoss: number;
  maxOrdersPerDay: number;
  maxQuantity: number;
  /** Limit / trigger price must be within this fraction of the last price. */
  maxPriceDeviation: number;
  allowedExchanges: AngelExchange[];
  allowedProducts: AngelProduct[];
}

export const DEFAULT_LIMITS: RiskLimits = {
  maxOrderValue: 25_000,
  maxPositionValue: 100_000,
  maxDailyLoss: 5_000,
  maxOrdersPerDay: 50,
  maxQuantity: 10_000,
  maxPriceDeviation: 0.2,
  allowedExchanges: ["NSE", "BSE"],
  allowedProducts: ["DELIVERY", "INTRADAY"],
};

function positiveNumber(raw: string | undefined, fallback: number): number {
  const v = Number(raw?.trim());
  return raw && raw.trim() !== "" && Number.isFinite(v) && v > 0 ? v : fallback;
}

function list<T extends string>(raw: string | undefined, allowed: readonly T[], fallback: T[]): T[] {
  if (!raw?.trim()) return fallback;
  const out = raw
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter((s): s is T => (allowed as readonly string[]).includes(s));
  return out.length > 0 ? out : fallback;
}

/** Limits from env. A missing, empty, zero, negative or non-numeric value falls back to the safe default. */
export function limitsFromEnv(env: Record<string, string | undefined> = process.env): RiskLimits {
  return {
    maxOrderValue: positiveNumber(env.LIVE_MAX_ORDER_VALUE_INR, DEFAULT_LIMITS.maxOrderValue),
    maxPositionValue: positiveNumber(env.LIVE_MAX_POSITION_VALUE_INR, DEFAULT_LIMITS.maxPositionValue),
    maxDailyLoss: positiveNumber(env.LIVE_MAX_DAILY_LOSS_INR, DEFAULT_LIMITS.maxDailyLoss),
    maxOrdersPerDay: Math.floor(positiveNumber(env.LIVE_MAX_ORDERS_PER_DAY, DEFAULT_LIMITS.maxOrdersPerDay)),
    maxQuantity: Math.floor(positiveNumber(env.LIVE_MAX_QUANTITY, DEFAULT_LIMITS.maxQuantity)),
    maxPriceDeviation: Math.min(0.5, positiveNumber(env.LIVE_MAX_PRICE_DEVIATION, DEFAULT_LIMITS.maxPriceDeviation)),
    allowedExchanges: list(env.LIVE_ALLOWED_EXCHANGES, ["NSE", "BSE", "NFO", "MCX", "BFO"] as const, DEFAULT_LIMITS.allowedExchanges),
    allowedProducts: list(env.LIVE_ALLOWED_PRODUCTS, ["DELIVERY", "CARRYFORWARD", "MARGIN", "INTRADAY"] as const, DEFAULT_LIMITS.allowedProducts),
  };
}

export interface RiskContext {
  /** Last traded price of the instrument; null when no quote could be fetched. */
  ltp: number | null;
  lotSize: number;
  tickSize: number;
  positions: LivePosition[];
  /** Live orders placed today (IST) by this user, from the audit log. */
  ordersToday: number;
}

export interface RiskCheck {
  id: "exchange" | "product" | "quantity" | "price" | "order_value" | "position_value" | "daily_loss" | "orders_per_day";
  label: string;
  ok: boolean;
  /** Skipped because the order is an exit. */
  skipped?: boolean;
  detail: string;
}

export interface RiskResult {
  ok: boolean;
  isExit: boolean;
  /** Price used for value checks: limit price for limit orders, else the last price. */
  referencePrice: number | null;
  estimatedValue: number | null;
  dayPnl: number | null;
  checks: RiskCheck[];
}

const inr = (v: number) => `₹${v.toLocaleString("en-IN", { maximumFractionDigits: 2 })}`;

export function netPosition(order: Pick<LiveOrder, "exchange" | "symboltoken" | "product">, positions: LivePosition[]): number {
  return positions
    .filter((p) => p.exchange === order.exchange && p.symboltoken === order.symboltoken && p.product === order.product)
    .reduce((s, p) => s + p.netQty, 0);
}

/** An exit only reduces an existing position: sell ≤ long, or buy ≤ short, same instrument and product. */
export function isExitOrder(order: LiveOrder, positions: LivePosition[]): boolean {
  const net = netPosition(order, positions);
  if (order.side === "SELL") return net > 0 && order.quantity <= net;
  return net < 0 && order.quantity <= -net;
}

/** Sum of day P&L; null when any open position's P&L is unknown. */
export function dayPnl(positions: LivePosition[]): number | null {
  let total = 0;
  for (const p of positions) {
    if (p.pnl === null) return null;
    total += p.pnl;
  }
  return total;
}

function multipleOf(value: number, step: number): boolean {
  if (!(step > 0)) return true;
  const r = value / step;
  return Math.abs(r - Math.round(r)) < 1e-6;
}

export function checkRisk(order: LiveOrder, ctx: RiskContext, limits: RiskLimits): RiskResult {
  const checks: RiskCheck[] = [];
  const exit = isExitOrder(order, ctx.positions);
  const add = (c: RiskCheck) => checks.push(c);

  add({
    id: "exchange",
    label: "Exchange allowed",
    ok: limits.allowedExchanges.includes(order.exchange),
    detail: limits.allowedExchanges.includes(order.exchange) ? order.exchange : `${order.exchange} is not enabled (allowed: ${limits.allowedExchanges.join(", ")})`,
  });
  add({
    id: "product",
    label: "Product allowed",
    ok: limits.allowedProducts.includes(order.product),
    detail: limits.allowedProducts.includes(order.product) ? order.product : `${order.product} is not enabled (allowed: ${limits.allowedProducts.join(", ")})`,
  });

  const lot = Math.max(1, ctx.lotSize || 1);
  const qtyProblem = !Number.isInteger(order.quantity) || order.quantity <= 0
    ? "Quantity must be a whole number above zero"
    : order.quantity > limits.maxQuantity
      ? `Quantity ${order.quantity} is above the ${limits.maxQuantity} sanity limit`
      : order.quantity % lot !== 0
        ? `Quantity must be a multiple of the lot size (${lot})`
        : null;
  add({ id: "quantity", label: "Quantity sane", ok: !qtyProblem, detail: qtyProblem ?? `${order.quantity} (lot ${lot})` });

  // Price sanity.
  const needsPrice = order.orderType === "LIMIT" || order.orderType === "STOPLOSS_LIMIT";
  const needsTrigger = order.orderType === "STOPLOSS_LIMIT" || order.orderType === "STOPLOSS_MARKET";
  let priceProblem: string | null = null;
  if (needsPrice && !(order.price > 0)) priceProblem = "Enter a limit price above zero";
  else if (needsTrigger && !(order.triggerPrice > 0)) priceProblem = "Enter a trigger price above zero";
  else if (needsPrice && !multipleOf(order.price, ctx.tickSize)) priceProblem = `Limit price must be a multiple of the tick size (${ctx.tickSize})`;
  else if (needsTrigger && !multipleOf(order.triggerPrice, ctx.tickSize)) priceProblem = `Trigger price must be a multiple of the tick size (${ctx.tickSize})`;
  else if (ctx.ltp === null || !(ctx.ltp > 0)) priceProblem = "No last price for this instrument: cannot size the order";
  else {
    const dev = limits.maxPriceDeviation;
    const far = (p: number) => Math.abs(p - ctx.ltp!) / ctx.ltp! > dev;
    if (needsPrice && far(order.price)) priceProblem = `Limit price is more than ${Math.round(dev * 100)}% away from the last price ${inr(ctx.ltp)}`;
    else if (needsTrigger && far(order.triggerPrice)) priceProblem = `Trigger price is more than ${Math.round(dev * 100)}% away from the last price ${inr(ctx.ltp)}`;
  }
  add({ id: "price", label: "Price sane", ok: !priceProblem, detail: priceProblem ?? (needsPrice ? `Limit ${inr(order.price)}` : `Last price ${inr(ctx.ltp!)}`) });

  const referencePrice = needsPrice && order.price > 0 ? order.price : ctx.ltp && ctx.ltp > 0 ? (needsTrigger ? Math.max(ctx.ltp, order.triggerPrice) : ctx.ltp) : null;
  const estimatedValue = referencePrice !== null && order.quantity > 0 ? referencePrice * order.quantity : null;
  const pnl = dayPnl(ctx.positions);

  if (exit) {
    const skip = (id: RiskCheck["id"], label: string) => add({ id, label, ok: true, skipped: true, detail: "Exit order: reduces an existing position" });
    skip("order_value", "Order value");
    skip("position_value", "Position value");
    skip("daily_loss", "Daily loss");
    skip("orders_per_day", "Orders today");
  } else {
    add({
      id: "order_value",
      label: "Order value",
      ok: estimatedValue !== null && estimatedValue <= limits.maxOrderValue,
      detail: estimatedValue === null ? "Order value unknown" : `${inr(estimatedValue)} of ${inr(limits.maxOrderValue)} max`,
    });
    const after = netPosition(order, ctx.positions) + (order.side === "BUY" ? order.quantity : -order.quantity);
    const posValue = referencePrice !== null ? Math.abs(after) * referencePrice : null;
    add({
      id: "position_value",
      label: "Position value",
      ok: posValue !== null && posValue <= limits.maxPositionValue,
      detail: posValue === null ? "Position value unknown" : `${inr(posValue)} after this order, ${inr(limits.maxPositionValue)} max`,
    });
    add({
      id: "daily_loss",
      label: "Daily loss",
      ok: pnl !== null && pnl > -limits.maxDailyLoss,
      detail:
        pnl === null
          ? "Today's P&L is unknown (no price for an open position): new positions are blocked"
          : pnl <= -limits.maxDailyLoss
            ? `Day P&L ${inr(pnl)} has reached the ${inr(limits.maxDailyLoss)} loss limit: only exits until tomorrow`
            : `Day P&L ${pnl >= 0 ? "+" : "−"}${inr(Math.abs(pnl))}, limit −${inr(limits.maxDailyLoss)}`,
    });
    add({
      id: "orders_per_day",
      label: "Orders today",
      ok: ctx.ordersToday < limits.maxOrdersPerDay,
      detail: `${ctx.ordersToday} of ${limits.maxOrdersPerDay} placed today`,
    });
  }

  return { ok: checks.every((c) => c.ok), isExit: exit, referencePrice, estimatedValue, dayPnl: pnl, checks };
}
