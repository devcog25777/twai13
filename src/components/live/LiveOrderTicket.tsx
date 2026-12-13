"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Input, Modal, Select, Tabs, useToast } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { formatRupees } from "@/lib/format";
import type { RiskResult } from "@/lib/live/risk";
import type { OrderSummary } from "@/lib/live/service";
import { LiveApiError, liveBlocker, liveFetch, useLive } from "@/lib/store/live";
import { LiveNextStep } from "./LiveNextStep";

type OrderType = "MARKET" | "LIMIT" | "STOPLOSS_LIMIT" | "STOPLOSS_MARKET";
type Product = "DELIVERY" | "INTRADAY";

const TYPE_LABEL: Record<OrderType, string> = { MARKET: "Market", LIMIT: "Limit", STOPLOSS_LIMIT: "SL limit", STOPLOSS_MARKET: "SL market" };
const PRODUCT_LABEL: Record<string, string> = { DELIVERY: "Delivery (CNC)", INTRADAY: "Intraday (MIS)", CARRYFORWARD: "Carry forward (NRML)", MARGIN: "Margin" };

interface Preview {
  summary: OrderSummary;
  risk: RiskResult;
  token: string;
  expiresAt: number;
}

/** Last price for one NSE/BSE symbol from the Angel One quote route, every 5 s. */
function useAngelLtp(exchange: string, symbol: string, enabled: boolean) {
  const [ltp, setLtp] = useState<{ price: number; at: number } | null>(null);
  useEffect(() => {
    setLtp(null);
    if (!enabled || !/^[A-Z0-9&\-_.]{1,40}$/.test(symbol)) return;
    let alive = true;
    const name = `${exchange}:${symbol}`;
    const load = async () => {
      try {
        const r = await liveFetch<{ quotes: Record<string, { lastPrice: number }> }>(`/api/broker/angel/quote?i=${encodeURIComponent(name)}`);
        const q = r.quotes[name];
        if (alive) setLtp(q ? { price: q.lastPrice, at: Date.now() } : null);
      } catch {
        if (alive) setLtp(null);
      }
    };
    void load();
    const t = setInterval(load, 5000);
    return () => {
      alive = false;
      clearInterval(t);
    };
  }, [exchange, symbol, enabled]);
  return ltp;
}

/**
 * Live order ticket for NSE/BSE through Angel One. Review → server preview (risk check and a
 * 60 s confirmation token) → explicit "Place live order" in a modal. Nothing is sent before that.
 */
export function LiveOrderTicket({ exchange: fixedExchange, symbol: fixedSymbol, onPlaced }: { exchange?: "NSE" | "BSE"; symbol?: string; onPlaced?: () => void }) {
  const live = useLive((s) => s.state);
  const refreshLive = useLive((s) => s.refresh);
  const blocker = liveBlocker(live);
  const { push } = useToast();
  const [exchange, setExchange] = useState<"NSE" | "BSE">(fixedExchange ?? "NSE");
  const [symbol, setSymbol] = useState(fixedSymbol ?? "");
  const [side, setSide] = useState<"BUY" | "SELL">("BUY");
  const [product, setProduct] = useState<Product>("DELIVERY");
  const [type, setType] = useState<OrderType>("LIMIT");
  const [qty, setQty] = useState("");
  const [price, setPrice] = useState("");
  const [trigger, setTrigger] = useState("");
  const [busy, setBusy] = useState(false);
  const [error, setError] = useState<{ message: string; risk: RiskResult | null } | null>(null);
  const [preview, setPreview] = useState<Preview | null>(null);
  const [now, setNow] = useState(() => Date.now());

  useEffect(() => {
    if (!live) void refreshLive();
  }, [live, refreshLive]);
  useEffect(() => {
    if (!preview) return;
    const t = setInterval(() => setNow(Date.now()), 500);
    return () => clearInterval(t);
  }, [preview]);

  const sym = symbol.trim().toUpperCase();
  const ltp = useAngelLtp(exchange, sym, blocker === null);
  const usesPrice = type === "LIMIT" || type === "STOPLOSS_LIMIT";
  const usesTrigger = type === "STOPLOSS_LIMIT" || type === "STOPLOSS_MARKET";
  const order = {
    exchange,
    symbol: sym,
    side,
    product,
    orderType: type,
    duration: "DAY" as const,
    quantity: Number(qty),
    price: usesPrice ? Number(price) : 0,
    triggerPrice: usesTrigger ? Number(trigger) : 0,
  };
  const ready = sym.length > 0 && Number.isInteger(order.quantity) && order.quantity > 0 && (!usesPrice || order.price > 0) && (!usesTrigger || order.triggerPrice > 0);
  const estimate = order.quantity > 0 ? order.quantity * (usesPrice && order.price > 0 ? order.price : (ltp?.price ?? 0)) : 0;

  const review = useCallback(async () => {
    setBusy(true);
    setError(null);
    try {
      const r = await liveFetch<Preview & { ok: true }>("/api/broker/angel/orders/preview", { method: "POST", body: { order } });
      setNow(Date.now());
      setPreview(r);
    } catch (e) {
      const err = e as LiveApiError;
      setError({ message: err.message, risk: err.risk ?? null });
      if (err.code === "kill_switch" || err.code === "live_disabled" || err.code === "login_required") void refreshLive();
    } finally {
      setBusy(false);
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [JSON.stringify(order), refreshLive]);

  const place = async () => {
    if (!preview) return;
    setBusy(true);
    try {
      const r = await liveFetch<{ orderId: string; warning?: string }>("/api/broker/angel/orders", { method: "POST", body: { order, confirmation: preview.token } });
      push({ tone: "success", title: `Live order sent · ${r.orderId}`, body: r.warning ?? `${side} ${order.quantity} ${exchange}:${sym} sent to Angel One. Check the order book for its status.` });
      setPreview(null);
      setQty("");
      onPlaced?.();
    } catch (e) {
      const err = e as LiveApiError;
      push({ tone: "error", title: "Live order not sent", body: err.message });
      setError({ message: err.message, risk: err.risk ?? null });
      setPreview(null);
    } finally {
      setBusy(false);
    }
  };

  const secondsLeft = preview ? Math.max(0, Math.ceil((preview.expiresAt - now) / 1000)) : 0;

  return (
    <section aria-labelledby="live-ticket-title" className="panel overflow-hidden border-loss/60">
      <header className="flex items-center justify-between gap-2 bg-loss px-4 py-2 text-bg">
        <h2 id="live-ticket-title" className="text-bg font-mono text-[12px] font-semibold uppercase tracking-[0.14em]">
          Live order · Angel One
        </h2>
        <span className="font-mono text-[11px] uppercase tracking-[0.12em]">Real money</span>
      </header>
      {blocker ? (
        <div className="p-4">
          <LiveNextStep blocker={blocker} />
        </div>
      ) : (
        <form
          className="flex flex-col gap-3 p-4"
          aria-label="Live order ticket"
          onSubmit={(e) => {
            e.preventDefault();
            void review();
          }}
        >
          <p className="text-[12px] text-fg-secondary">
            Account <span className="num text-fg">{live?.angel.clientCode}</span>
            {live?.angel.userName ? ` · ${live.angel.userName}` : ""}
          </p>
          {fixedSymbol ? null : (
            <div className="grid grid-cols-[96px_minmax(0,1fr)] gap-2">
              <Select label="Exchange" value={exchange} onChange={(e) => setExchange(e.target.value as "NSE" | "BSE")} options={[{ value: "NSE", label: "NSE" }, { value: "BSE", label: "BSE" }]} />
              <Input label="Symbol" mono autoCapitalize="characters" placeholder="RELIANCE" value={symbol} onChange={(e) => setSymbol(e.target.value)} required />
            </div>
          )}
          <div className="flex items-baseline justify-between border-y border-line py-2">
            <span className="eyebrow">Last price</span>
            <span className="num text-[15px]">{ltp ? formatRupees(ltp.price) : sym ? "Waiting for quote" : "Enter a symbol"}</span>
          </div>
          <div role="radiogroup" aria-label="Side" className="grid grid-cols-2 gap-2">
            {(["BUY", "SELL"] as const).map((s) => (
              <button
                key={s}
                type="button"
                role="radio"
                aria-checked={side === s}
                onClick={() => setSide(s)}
                className={cn(
                  "h-10 rounded-md border text-sm font-semibold tracking-wide transition-colors",
                  side === s ? (s === "BUY" ? "border-gain bg-gain/10 text-gain" : "border-loss bg-loss/10 text-loss") : "border-line text-fg-secondary hover:bg-surface-2",
                )}
              >
                {s}
              </button>
            ))}
          </div>
          <Tabs idBase="live-product" label="Product" size="sm" controlsPanels={false} items={[{ id: "DELIVERY", label: "Delivery" }, { id: "INTRADAY", label: "Intraday" }]} value={product} onChange={(v) => setProduct(v as Product)} />
          <Tabs idBase="live-type" label="Order type" size="sm" controlsPanels={false} items={(Object.keys(TYPE_LABEL) as OrderType[]).map((t) => ({ id: t, label: TYPE_LABEL[t] }))} value={type} onChange={(v) => setType(v as OrderType)} />
          <div className="grid grid-cols-2 gap-2">
            <Input label="Quantity (shares)" mono type="number" inputMode="numeric" min={1} step={1} value={qty} onChange={(e) => setQty(e.target.value)} required />
            {usesPrice ? (
              <Input label="Limit price (₹)" mono type="number" inputMode="decimal" min={0} step="0.05" value={price} onChange={(e) => setPrice(e.target.value)} placeholder={ltp ? ltp.price.toFixed(2) : ""} required />
            ) : (
              <p className="self-end pb-2 text-[12px] text-fg-muted">Angel One converts market orders to limit orders within its price-protection band.</p>
            )}
            {usesTrigger ? (
              <Input label="Trigger price (₹)" mono type="number" inputMode="decimal" min={0} step="0.05" value={trigger} onChange={(e) => setTrigger(e.target.value)} required />
            ) : null}
          </div>
          <p className="num text-[12px] text-fg-secondary">Est. value {estimate > 0 ? formatRupees(estimate) : "appears once quantity and price are set"}</p>
          {error ? (
            <div role="alert" className="border-l-2 border-loss pl-3 text-[12.5px]">
              <p className="text-loss">{error.message}</p>
              {error.risk ? (
                <ul className="mt-1 text-fg-secondary">
                  {error.risk.checks.filter((c) => !c.ok).map((c) => (
                    <li key={c.id}>{c.label}: {c.detail}</li>
                  ))}
                </ul>
              ) : null}
            </div>
          ) : null}
          <Button type="submit" variant="outline" className="border-loss text-loss hover:bg-loss/10" loading={busy && !preview} disabled={!ready || busy}>
            Review live {side.toLowerCase()} order
          </Button>
          <p className="text-[11px] text-fg-muted">Nothing is sent until you confirm. Server-side limits, the kill switch and an audit log apply to every live order. Not investment advice.</p>
        </form>
      )}
      <Modal
        open={Boolean(preview)}
        onClose={() => setPreview(null)}
        title="Confirm LIVE order"
        description="This sends a real order to your Angel One account."
        footer={
          <>
            <Button onClick={() => setPreview(null)}>Cancel</Button>
            {secondsLeft > 0 ? (
              <Button className="bg-loss text-bg hover:bg-loss/90" onClick={() => void place()} loading={busy} disabled={busy}>
                Place live order
              </Button>
            ) : (
              <Button variant="outline" onClick={() => void review()}>Review again</Button>
            )}
          </>
        }
      >
        {preview ? (
          <div className="flex flex-col gap-4">
            <p className="flex items-center justify-between bg-loss px-3 py-2 font-mono text-[12px] font-semibold uppercase tracking-[0.12em] text-bg">
              <span>Live · real money</span>
              <span aria-live="polite">{secondsLeft > 0 ? `Expires in ${secondsLeft}s` : "Expired"}</span>
            </p>
            <dl className="ruled text-[13.5px]">
              {(
                [
                  ["Account", `${preview.summary.account.clientCode}${preview.summary.account.name ? ` · ${preview.summary.account.name}` : ""}`],
                  ["Symbol", `${preview.summary.exchange}:${preview.summary.tradingsymbol}`],
                  ["Side", preview.summary.side],
                  ["Quantity", String(preview.summary.quantity)],
                  ["Type", TYPE_LABEL[preview.summary.orderType as OrderType] ?? preview.summary.orderType],
                  ["Product", PRODUCT_LABEL[preview.summary.product] ?? preview.summary.product],
                  ["Price", preview.summary.price > 0 ? formatRupees(preview.summary.price) : "Market (within price protection)"],
                  ...(preview.summary.triggerPrice > 0 ? [["Trigger", formatRupees(preview.summary.triggerPrice)]] : []),
                  ["Last price", preview.summary.ltp ? formatRupees(preview.summary.ltp) : "No quote"],
                  ["Est. value", preview.summary.estimatedValue ? formatRupees(preview.summary.estimatedValue) : "Unknown"],
                ] as [string, string][]
              ).map(([k, v]) => (
                <div key={k} className="flex items-baseline justify-between gap-3 py-1.5">
                  <dt className="text-fg-secondary">{k}</dt>
                  <dd className={cn("num text-right", k === "Side" && (v === "BUY" ? "text-gain" : "text-loss"), k === "Symbol" && "font-semibold")}>{v}</dd>
                </div>
              ))}
            </dl>
            <div>
              <p className="eyebrow mb-1">Risk checks{preview.risk.isExit ? " · exit order" : ""}</p>
              <ul className="ruled text-[12.5px]">
                {preview.risk.checks.map((c) => (
                  <li key={c.id} className="flex items-baseline justify-between gap-3 py-1">
                    <span>{c.label}</span>
                    <span className={cn("text-right", c.ok ? "text-fg-secondary" : "text-loss")}>{c.ok ? (c.skipped ? "Skipped · " : "Pass · ") : "Fail · "}{c.detail}</span>
                  </li>
                ))}
              </ul>
            </div>
          </div>
        ) : null}
      </Modal>
    </section>
  );
}
