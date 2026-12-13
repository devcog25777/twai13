"use client";
import { useCallback, useEffect, useState } from "react";
import { Button, Modal, Table, useToast, type Column } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { AsOf } from "@/components/common/AsOf";
import type { LiveOrderRow, LivePosition } from "@/lib/brokers/angel-orders";
import { formatRupees, formatSigned } from "@/lib/format";
import { LiveApiError, liveFetch } from "@/lib/store/live";

function useAngelList<T>(url: string, key: string, enabled: boolean, reloadKey: number) {
  const [rows, setRows] = useState<T[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const [at, setAt] = useState<number | null>(null);
  const load = useCallback(async () => {
    try {
      const r = await liveFetch<Record<string, T[]> & { fetchedAt: number }>(url);
      setRows(r[key] ?? []);
      setAt(r.fetchedAt);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, [url, key]);
  useEffect(() => {
    if (!enabled) return;
    void load();
    const t = setInterval(load, 15_000);
    return () => clearInterval(t);
  }, [enabled, load, reloadKey]);
  return { rows, error, at, reload: load };
}

const sideCell = (s: string) => <span className={cn("num font-semibold", s === "BUY" ? "text-gain" : s === "SELL" ? "text-loss" : "")}>{s}</span>;

export function LiveOrderBook({ enabled, reloadKey = 0 }: { enabled: boolean; reloadKey?: number }) {
  const { rows, error, at, reload } = useAngelList<LiveOrderRow>("/api/broker/angel/orders", "orders", enabled, reloadKey);
  const [cancel, setCancel] = useState<LiveOrderRow | null>(null);
  const [busy, setBusy] = useState(false);
  const { push } = useToast();
  const columns: Column<LiveOrderRow>[] = [
    { key: "sym", header: "Symbol", cell: (o) => <span className="num font-medium">{o.exchange}:{o.tradingsymbol}</span> },
    { key: "side", header: "Side", cell: (o) => sideCell(o.side) },
    { key: "qty", header: "Qty", align: "right", cell: (o) => <span className="num">{o.filled}/{o.quantity}</span> },
    { key: "px", header: "Price", align: "right", hideBelow: "sm", cell: (o) => <span className="num">{o.price > 0 ? formatRupees(o.price) : "Market"}</span> },
    { key: "type", header: "Type", hideBelow: "md", cell: (o) => <span className="num text-fg-secondary">{o.orderType} · {o.product}</span> },
    { key: "status", header: "Status", cell: (o) => <span className="text-[12.5px]" title={o.message ?? undefined}>{o.status || "unknown"}</span> },
    { key: "time", header: "Updated", hideBelow: "lg", cell: (o) => <span className="num text-fg-muted">{o.updatedAt ?? "not reported"}</span> },
    { key: "act", header: <span className="sr-only">Actions</span>, align: "right", cell: (o) => (o.cancellable ? <Button size="sm" variant="danger" onClick={() => setCancel(o)}>Cancel</Button> : null) },
  ];
  return (
    <section aria-labelledby="live-orders-title" className="panel">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="live-orders-title" className="text-[15px] font-semibold">Order book <span className="eyebrow ml-1">Angel One · today</span></h2>
        <AsOf ts={at} staleAfterMs={30_000} />
      </header>
      {error ? (
        <p role="alert" className="px-4 py-3 text-[13px] text-loss">{error}</p>
      ) : (
        <Table caption="Live orders today" rows={rows ?? []} rowKey={(o) => o.orderId} columns={columns} dense empty={rows === null ? "Loading the order book…" : "No orders today. Orders you place here or in the Angel One app appear within 15 seconds."} />
      )}
      <Modal
        open={Boolean(cancel)}
        onClose={() => setCancel(null)}
        title="Cancel live order?"
        description={cancel ? `${cancel.side} ${cancel.quantity} ${cancel.exchange}:${cancel.tradingsymbol} · order ${cancel.orderId}` : undefined}
        size="sm"
        footer={
          <>
            <Button onClick={() => setCancel(null)}>Keep order</Button>
            <Button
              variant="danger"
              loading={busy}
              onClick={async () => {
                if (!cancel) return;
                setBusy(true);
                try {
                  await liveFetch(`/api/broker/angel/orders?orderid=${encodeURIComponent(cancel.orderId)}&variety=${encodeURIComponent(cancel.variety)}`, { method: "DELETE" });
                  push({ tone: "success", title: `Cancel sent · ${cancel.orderId}` });
                } catch (e) {
                  push({ tone: "error", title: "Cancel failed", body: (e as LiveApiError).message });
                } finally {
                  setBusy(false);
                  setCancel(null);
                  void reload();
                }
              }}
            >
              Cancel order
            </Button>
          </>
        }
      />
    </section>
  );
}

export function LivePositions({ enabled, reloadKey = 0 }: { enabled: boolean; reloadKey?: number }) {
  const { rows, error, at } = useAngelList<LivePosition>("/api/broker/angel/positions", "positions", enabled, reloadKey);
  const columns: Column<LivePosition>[] = [
    { key: "sym", header: "Symbol", cell: (p) => <span className="num font-medium">{p.exchange}:{p.tradingsymbol}</span> },
    { key: "prod", header: "Product", hideBelow: "sm", cell: (p) => <span className="num text-fg-secondary">{p.product}</span> },
    { key: "net", header: "Net qty", align: "right", cell: (p) => <span className="num">{p.netQty}</span> },
    { key: "avg", header: "Avg", align: "right", hideBelow: "md", cell: (p) => <span className="num">{p.avgPrice ? formatRupees(p.avgPrice) : "n/a"}</span> },
    { key: "ltp", header: "LTP", align: "right", hideBelow: "md", cell: (p) => <span className="num">{p.ltp !== null ? formatRupees(p.ltp) : "not reported"}</span> },
    {
      key: "pnl",
      header: "Day P&L",
      align: "right",
      cell: (p) => (p.pnl === null ? <span className="text-[12px] text-fg-muted">No price yet</span> : <span className={cn("num", p.pnl > 0 ? "text-gain" : p.pnl < 0 ? "text-loss" : "")}>{formatSigned(p.pnl)}</span>),
    },
  ];
  return (
    <section aria-labelledby="live-pos-title" className="panel">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="live-pos-title" className="text-[15px] font-semibold">Positions <span className="eyebrow ml-1">Angel One · today</span></h2>
        <AsOf ts={at} staleAfterMs={30_000} />
      </header>
      {error ? (
        <p role="alert" className="px-4 py-3 text-[13px] text-loss">{error}</p>
      ) : (
        <Table caption="Live positions" rows={rows ?? []} rowKey={(p) => `${p.exchange}:${p.symboltoken}:${p.product}`} columns={columns} dense empty={rows === null ? "Loading positions…" : "No open positions today. Delivery holdings are under Portfolio."} />
      )}
    </section>
  );
}
