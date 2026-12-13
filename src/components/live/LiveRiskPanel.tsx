"use client";
import { useCallback, useEffect, useState } from "react";
import { Badge, Button, Input, Modal, useToast } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { formatDateTime, formatRupees } from "@/lib/format";
import type { AuditRow } from "@/lib/live/store";
import { LiveApiError, liveBlocker, liveFetch, useLive } from "@/lib/store/live";
import { LiveNextStep } from "./LiveNextStep";

/** Live kill switch (server-side, persisted) with a typed confirm step, plus the live limits in force. */
export function LiveKillSwitch() {
  const live = useLive((s) => s.state);
  const refresh = useLive((s) => s.refresh);
  const { push } = useToast();
  const [confirm, setConfirm] = useState<null | "ENGAGE" | "RELEASE">(null);
  const [typed, setTyped] = useState("");
  const [reason, setReason] = useState("");
  const [busy, setBusy] = useState(false);
  useEffect(() => {
    void refresh();
  }, [refresh]);

  const blocker = liveBlocker(live);
  const engaged = Boolean(live?.killSwitch?.engaged);
  const canToggle = blocker === null || blocker.kind === "kill_switch";

  const submit = async () => {
    if (!confirm) return;
    setBusy(true);
    try {
      const r = await liveFetch<{ cancelled: string[]; failed: { orderId: string }[]; note: string | null }>("/api/live/kill-switch", {
        method: "POST",
        body: { engaged: confirm === "ENGAGE", confirm, reason: reason || undefined },
      });
      push({
        tone: confirm === "ENGAGE" ? "warning" : "success",
        title: confirm === "ENGAGE" ? "Live kill switch engaged" : "Live kill switch released",
        body:
          confirm === "ENGAGE"
            ? `${r.cancelled.length} open order(s) cancelled${r.failed.length ? `, ${r.failed.length} could not be cancelled: check the Angel One app` : ""}.${r.note ? ` ${r.note}` : ""}`
            : r.note ?? undefined,
      });
    } catch (e) {
      push({ tone: "error", title: "Kill switch not changed", body: (e as LiveApiError).message });
    } finally {
      setBusy(false);
      setConfirm(null);
      setTyped("");
      setReason("");
      void refresh();
    }
  };

  return (
    <section id="live-kill" aria-labelledby="live-kill-title" className={cn("panel", engaged && "border-loss")}>
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="live-kill-title" className="flex items-center gap-2 text-[15px] font-semibold">
          Live kill switch
          {live?.enabled ? engaged ? <Badge tone="bear">Engaged</Badge> : <Badge tone="bull">Released · live orders allowed</Badge> : <Badge>Live off</Badge>}
        </h2>
        <span className="eyebrow">Angel One · server-side</span>
      </header>
      <div className="flex flex-col gap-4 p-4">
        <p className="text-sm text-fg-secondary">
          Engaging blocks every new live order and cancels your open Angel One orders through the API. It is stored in the database, so it holds across devices and restarts. Exits are blocked too while it is engaged: close positions in the Angel One app if you need to.
        </p>
        {live?.killSwitch?.updatedAt ? (
          <p className="num text-[12px] text-fg-muted">
            Last changed {formatDateTime(Date.parse(live.killSwitch.updatedAt))} by {live.killSwitch.updatedBy ?? "unknown"}
            {live.killSwitch.reason ? ` · ${live.killSwitch.reason}` : ""}
          </p>
        ) : null}
        {canToggle ? (
          <div>
            {engaged ? (
              <Button variant="outline" onClick={() => setConfirm("RELEASE")}>Release kill switch</Button>
            ) : (
              <Button className="bg-loss text-bg hover:bg-loss/90" icon="power" onClick={() => setConfirm("ENGAGE")}>Engage kill switch</Button>
            )}
          </div>
        ) : blocker ? (
          <LiveNextStep blocker={blocker} compact />
        ) : null}
        {live ? (
          <dl className="ruled border-t border-line text-[13px]">
            {(
              [
                ["Max order value", formatRupees(live.limits.maxOrderValue, 0)],
                ["Max position value", formatRupees(live.limits.maxPositionValue, 0)],
                ["Max daily loss (blocks new positions, exits allowed)", formatRupees(live.limits.maxDailyLoss, 0)],
                ["Max orders per day", String(live.limits.maxOrdersPerDay)],
                ["Max quantity per order", String(live.limits.maxQuantity)],
                ["Exchanges", live.limits.allowedExchanges.join(", ")],
                ["Products", live.limits.allowedProducts.join(", ")],
              ] as [string, string][]
            ).map(([k, v]) => (
              <div key={k} className="flex items-baseline justify-between gap-3 py-1.5">
                <dt className="text-fg-secondary">{k}</dt>
                <dd className="num text-right">{v}</dd>
              </div>
            ))}
          </dl>
        ) : null}
      </div>
      <Modal
        open={Boolean(confirm)}
        onClose={() => setConfirm(null)}
        title={confirm === "ENGAGE" ? "Engage the live kill switch?" : "Release the live kill switch?"}
        description={confirm === "ENGAGE" ? "All open Angel One orders will be cancelled and new live orders blocked until released." : "Live orders will be allowed again, within the server's risk limits."}
        size="sm"
        footer={
          <>
            <Button onClick={() => setConfirm(null)}>Cancel</Button>
            <Button
              className={confirm === "ENGAGE" ? "bg-loss text-bg hover:bg-loss/90" : undefined}
              variant={confirm === "ENGAGE" ? "secondary" : "primary"}
              loading={busy}
              disabled={typed.trim().toUpperCase() !== confirm || busy}
              onClick={() => void submit()}
            >
              {confirm === "ENGAGE" ? "Engage" : "Release"}
            </Button>
          </>
        }
      >
        <div className="flex flex-col gap-3">
          <Input label={`Type ${confirm ?? ""} to confirm`} mono autoComplete="off" value={typed} onChange={(e) => setTyped(e.target.value)} />
          <Input label="Reason (optional, saved in the audit log)" value={reason} maxLength={200} onChange={(e) => setReason(e.target.value)} />
        </div>
      </Modal>
    </section>
  );
}

const ACTION_LABEL: Record<string, string> = { preview: "Preview", place: "Place", cancel: "Cancel", reject: "Rejected", kill_switch: "Kill switch" };

function describe(r: AuditRow): string {
  const req = (r.request ?? {}) as { order?: { side?: string; quantity?: number; exchange?: string; tradingsymbol?: string }; engaged?: boolean; orderId?: string };
  if (r.action === "kill_switch") return req.engaged ? "Engaged" : "Released";
  if (r.action === "cancel") return `Order ${req.orderId ?? r.orderId ?? ""}`;
  const o = req.order;
  return o ? `${o.side} ${o.quantity} ${o.exchange}:${o.tradingsymbol}` : "";
}

/** The latest 100 audit entries (preview, place, cancel, reject, kill-switch). */
export function LiveAuditLog() {
  const live = useLive((s) => s.state);
  const blocker = liveBlocker(live);
  const usable = blocker === null || blocker.kind === "kill_switch";
  const [rows, setRows] = useState<AuditRow[] | null>(null);
  const [error, setError] = useState<string | null>(null);
  const load = useCallback(async () => {
    try {
      setRows((await liveFetch<{ entries: AuditRow[] }>("/api/live/audit")).entries);
      setError(null);
    } catch (e) {
      setError((e as Error).message);
    }
  }, []);
  useEffect(() => {
    if (usable) void load();
  }, [usable, load, live?.killSwitch?.engaged]);

  return (
    <section aria-labelledby="audit-title" className="panel">
      <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
        <h2 id="audit-title" className="text-[15px] font-semibold">Live audit log <span className="eyebrow ml-1">Latest 100</span></h2>
        {usable ? <Button size="sm" variant="ghost" icon="refresh" onClick={() => void load()}>Refresh</Button> : null}
      </header>
      {!usable ? (
        <p className="px-4 py-4 text-sm text-fg-secondary">
          Every live preview, order, cancel, rejection and kill-switch change is recorded in Postgres and listed here once live trading is set up and you are logged in to Angel One.
        </p>
      ) : error ? (
        <p role="alert" className="px-4 py-3 text-[13px] text-loss">{error}</p>
      ) : rows === null ? (
        <p className="px-4 py-4 text-sm text-fg-muted">Loading the audit log…</p>
      ) : rows.length === 0 ? (
        <p className="px-4 py-4 text-sm text-fg-secondary">No live activity yet. Your first preview will appear here.</p>
      ) : (
        <div className="max-h-[480px] overflow-auto" tabIndex={0} role="region" aria-label="Live audit log entries">
          <table className="w-full border-separate border-spacing-0 text-left text-[12.5px]">
            <caption className="sr-only">Live audit log</caption>
            <thead>
              <tr>
                {["Time", "Action", "Order", "Status", "Detail"].map((h, i) => (
                  <th key={h} scope="col" className={cn("sticky top-0 border-b border-line-strong bg-surface-1 px-3 py-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-fg-muted", i === 4 && "hidden md:table-cell")}>
                    {h}
                  </th>
                ))}
              </tr>
            </thead>
            <tbody>
              {rows.map((r) => (
                <tr key={r.id}>
                  <td className="num whitespace-nowrap border-b border-line/70 px-3 py-1.5 text-fg-secondary">{formatDateTime(Date.parse(r.at), "Asia/Kolkata", true)}</td>
                  <td className="border-b border-line/70 px-3 py-1.5">{ACTION_LABEL[r.action] ?? r.action}</td>
                  <td className="num border-b border-line/70 px-3 py-1.5">{describe(r)}</td>
                  <td className={cn("border-b border-line/70 px-3 py-1.5", r.status === "error" || r.status === "rejected" ? "text-loss" : r.status === "pending" ? "text-caution" : "text-fg-secondary")}>{r.status}</td>
                  <td className="hidden border-b border-line/70 px-3 py-1.5 text-fg-secondary md:table-cell">{r.orderId ? `#${r.orderId} ` : ""}{r.message ?? ""}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      )}
    </section>
  );
}
