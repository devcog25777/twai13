/**
 * Angel One SmartAPI order mapping (pure, unit-tested).
 *
 * Field names and enum values verified against the official docs on 2026-12-13:
 * https://smartapi.angelbroking.com/docs/Orders  ("Order Constants", "Order Parameters",
 * "Place Order Request", "Cancel Order Request", "Get Order Book") and
 * https://smartapi.angelbroking.com/docs/Portfolio ("Get Position").
 *
 *   variety          NORMAL | STOPLOSS | ROBO
 *   transactiontype  BUY | SELL
 *   ordertype        MARKET | LIMIT | STOPLOSS_LIMIT | STOPLOSS_MARKET
 *   producttype      DELIVERY | CARRYFORWARD | MARGIN | INTRADAY | BO
 *   duration         DAY | IOC   (IOC is not allowed for commodities)
 *   exchange         BSE | NSE | NFO | MCX | BFO
 *
 * Every value in the request body is sent as a string, as in the docs' example.
 */

export const ANGEL_ORDER_TYPES = ["MARKET", "LIMIT", "STOPLOSS_LIMIT", "STOPLOSS_MARKET"] as const;
export const ANGEL_PRODUCTS = ["DELIVERY", "CARRYFORWARD", "MARGIN", "INTRADAY"] as const;
export const ANGEL_EXCHANGES = ["NSE", "BSE", "NFO", "MCX", "BFO"] as const;
export const ANGEL_DURATIONS = ["DAY", "IOC"] as const;

export type AngelOrderType = (typeof ANGEL_ORDER_TYPES)[number];
export type AngelProduct = (typeof ANGEL_PRODUCTS)[number];
export type AngelExchange = (typeof ANGEL_EXCHANGES)[number];
export type AngelDuration = (typeof ANGEL_DURATIONS)[number];
export type AngelVariety = "NORMAL" | "STOPLOSS";
export type Side = "BUY" | "SELL";

/** A fully resolved live order: the instrument has been looked up in Angel's master. */
export interface LiveOrder {
  exchange: AngelExchange;
  /** Angel trading symbol, e.g. "SBIN-EQ" */
  tradingsymbol: string;
  /** Angel symbol token, e.g. "3045" */
  symboltoken: string;
  side: Side;
  orderType: AngelOrderType;
  product: AngelProduct;
  duration: AngelDuration;
  quantity: number;
  /** Limit price (LIMIT, STOPLOSS_LIMIT); 0 otherwise. */
  price: number;
  /** Trigger price (STOPLOSS_*); 0 otherwise. */
  triggerPrice: number;
}

/** Stop-loss order types go in the STOPLOSS variety; everything else is NORMAL. */
export function varietyFor(orderType: AngelOrderType): AngelVariety {
  return orderType === "STOPLOSS_LIMIT" || orderType === "STOPLOSS_MARKET" ? "STOPLOSS" : "NORMAL";
}

const num = (n: number) => (Number.isFinite(n) ? String(Number(n.toFixed(2))) : "0");

export interface AngelPlaceOrderBody {
  variety: AngelVariety;
  tradingsymbol: string;
  symboltoken: string;
  transactiontype: Side;
  exchange: AngelExchange;
  ordertype: AngelOrderType;
  producttype: AngelProduct;
  duration: AngelDuration;
  price: string;
  triggerprice: string;
  squareoff: string;
  stoploss: string;
  quantity: string;
  ordertag?: string;
}

/** LiveOrder → body for POST /rest/secure/angelbroking/order/v1/placeOrder. */
export function toAngelPlaceOrder(o: LiveOrder, ordertag?: string): AngelPlaceOrderBody {
  const usesPrice = o.orderType === "LIMIT" || o.orderType === "STOPLOSS_LIMIT";
  const usesTrigger = o.orderType === "STOPLOSS_LIMIT" || o.orderType === "STOPLOSS_MARKET";
  const body: AngelPlaceOrderBody = {
    variety: varietyFor(o.orderType),
    tradingsymbol: o.tradingsymbol,
    symboltoken: o.symboltoken,
    transactiontype: o.side,
    exchange: o.exchange,
    ordertype: o.orderType,
    producttype: o.product,
    duration: o.duration,
    price: usesPrice ? num(o.price) : "0",
    triggerprice: usesTrigger ? num(o.triggerPrice) : "0",
    squareoff: "0",
    stoploss: "0",
    quantity: String(Math.trunc(o.quantity)),
  };
  // Docs: "The length of the tag should be less than 20 characters."
  if (ordertag) body.ordertag = ordertag.replace(/[^A-Za-z0-9_-]/g, "").slice(0, 19);
  return body;
}

/** Body for POST /rest/secure/angelbroking/order/v1/cancelOrder. */
export function toAngelCancelOrder(orderid: string, variety: AngelVariety = "NORMAL"): { variety: AngelVariety; orderid: string } {
  return { variety, orderid: String(orderid) };
}

/** One row of GET /rest/secure/angelbroking/order/v1/getOrderBook, as documented. */
export interface AngelOrderRow {
  variety?: string;
  ordertype?: string;
  producttype?: string;
  duration?: string;
  price?: string | number;
  triggerprice?: string | number;
  quantity?: string | number;
  tradingsymbol?: string;
  transactiontype?: string;
  exchange?: string;
  symboltoken?: string | null;
  averageprice?: string | number;
  filledshares?: string | number;
  unfilledshares?: string | number;
  orderid?: string | number;
  text?: string;
  status?: string;
  orderstatus?: string;
  updatetime?: string;
  uniqueorderid?: string;
}

export interface LiveOrderRow {
  orderId: string;
  uniqueOrderId: string | null;
  variety: string;
  exchange: string;
  tradingsymbol: string;
  symboltoken: string | null;
  side: string;
  orderType: string;
  product: string;
  quantity: number;
  filled: number;
  pending: number;
  price: number;
  triggerPrice: number;
  averagePrice: number;
  status: string;
  message: string | null;
  updatedAt: string | null;
  cancellable: boolean;
}

const n = (v: unknown) => {
  const x = typeof v === "number" ? v : Number(String(v ?? "").replace(/\s/g, ""));
  return Number.isFinite(x) ? x : 0;
};

const FINAL_STATUSES = new Set(["complete", "cancelled", "rejected"]);

export function isCancellableStatus(status: string): boolean {
  const s = status.trim().toLowerCase();
  return s !== "" && !FINAL_STATUSES.has(s);
}

export function parseOrderBook(rows: AngelOrderRow[] | null | undefined): LiveOrderRow[] {
  return (rows ?? []).map((r) => {
    const status = String(r.orderstatus || r.status || "").trim();
    return {
      orderId: String(r.orderid ?? ""),
      uniqueOrderId: r.uniqueorderid ? String(r.uniqueorderid) : null,
      variety: String(r.variety ?? "NORMAL"),
      exchange: String(r.exchange ?? ""),
      tradingsymbol: String(r.tradingsymbol ?? ""),
      symboltoken: r.symboltoken ? String(r.symboltoken) : null,
      side: String(r.transactiontype ?? ""),
      orderType: String(r.ordertype ?? ""),
      product: String(r.producttype ?? ""),
      quantity: n(r.quantity),
      filled: n(r.filledshares),
      pending: n(r.unfilledshares),
      price: n(r.price),
      triggerPrice: n(r.triggerprice),
      averagePrice: n(r.averageprice),
      status,
      message: r.text ? String(r.text) : null,
      updatedAt: r.updatetime ? String(r.updatetime) : null,
      cancellable: isCancellableStatus(status),
    };
  });
}

/** One row of GET /rest/secure/angelbroking/order/v1/getPosition, as documented (ltp/pnl when present). */
export interface AngelPositionRow {
  exchange?: string;
  symboltoken?: string;
  producttype?: string;
  tradingsymbol?: string;
  symbolname?: string;
  buyqty?: string | number;
  sellqty?: string | number;
  buyamount?: string | number;
  sellamount?: string | number;
  netqty?: string | number;
  netprice?: string | number;
  avgnetprice?: string | number;
  lotsize?: string | number;
  ltp?: string | number;
  pnl?: string | number;
}

export interface LivePosition {
  exchange: string;
  symboltoken: string;
  tradingsymbol: string;
  product: string;
  netQty: number;
  buyQty: number;
  sellQty: number;
  buyAmount: number;
  sellAmount: number;
  avgPrice: number;
  ltp: number | null;
  /** Day P&L; null when the broker gave neither pnl nor ltp for an open position. */
  pnl: number | null;
}

const present = (v: unknown) => v !== undefined && v !== null && String(v).trim() !== "";

export function parsePositions(rows: AngelPositionRow[] | null | undefined): LivePosition[] {
  return (rows ?? []).map((r) => {
    const netQty = n(r.netqty);
    const buyAmount = n(r.buyamount);
    const sellAmount = n(r.sellamount);
    const ltp = present(r.ltp) ? n(r.ltp) : null;
    let pnl: number | null;
    if (present(r.pnl)) pnl = n(r.pnl);
    else if (netQty === 0) pnl = sellAmount - buyAmount;
    else if (ltp !== null) pnl = sellAmount - buyAmount + netQty * ltp;
    else pnl = null;
    return {
      exchange: String(r.exchange ?? ""),
      symboltoken: String(r.symboltoken ?? ""),
      tradingsymbol: String(r.tradingsymbol ?? ""),
      product: String(r.producttype ?? ""),
      netQty,
      buyQty: n(r.buyqty),
      sellQty: n(r.sellqty),
      buyAmount,
      sellAmount,
      avgPrice: n(r.avgnetprice ?? r.netprice),
      ltp,
      pnl,
    };
  });
}
