"use client";
import Link from "next/link";
import { useState } from "react";
import { Badge, Button, Input, Modal, Skeleton, Switch, useToast } from "@/components/ui";
import { cn } from "@/components/ui/cn";
import { LiveAuditLog, LiveKillSwitch } from "@/components/live/LiveRiskPanel";
import { dayKey } from "@/lib/paper/engine";
import { formatPercent, formatPrice, formatSigned } from "@/lib/format";
import { useMounted } from "@/lib/hooks/useNow";
import { usePaperValuation } from "@/lib/hooks/usePaperValuation";
import { usePaper } from "@/lib/store/paper";

function Meter({ label, used, limit }: { label: string; used: number; limit: number }) {
  const pct = limit > 0 ? Math.min(used / limit, 1.5) : 0;
  const tone = pct >= 1 ? "bg-loss" : pct >= 0.8 ? "bg-caution" : "bg-accent";
  return (
    <div className="h-1.5 w-full bg-surface-3" role="meter" aria-label={label} aria-valuemin={0} aria-valuemax={limit} aria-valuenow={Math.round(used)}>
      <div className={cn("h-1.5", tone)} style={{ width: `${Math.min(pct, 1) * 100}%` }} />
    </div>
  );
}

function SectionHead({ id, title, eyebrow, children }: { id: string; title: string; eyebrow?: string; children?: React.ReactNode }) {
  return (
    <header className="flex flex-wrap items-center justify-between gap-2 border-b border-line px-4 py-3">
      <h2 id={id} className="flex flex-wrap items-center gap-2 text-[15px] font-semibold">
        {title}
        {eyebrow ? <span className="eyebrow">{eyebrow}</span> : null}
      </h2>
      {children}
    </header>
  );
}

function PaperRisk() {
  const { state, valuation, prices, now } = usePaperValuation();
  const setKill = usePaper((s) => s.setKill);
  const setLimits = usePaper((s) => s.setLimits);
  const { push } = useToast();
  const [confirm, setConfirm] = useState(false);
  const [draft, setDraft] = useState<{ maxOrderNotional: string; maxPositionNotional: string; maxDailyLoss: string } | null>(null);
  if (now === null) return <Skeleton className="h-64 w-full" label="Loading the paper book" />;

  const positions = Object.values(state.positions).filter((p) => p.qty > 0);
  const exposures = positions
    .map((p) => ({ symbol: p.symbol, value: p.qty * (prices[p.symbol]?.price ?? p.avgPrice), priced: Boolean(prices[p.symbol]) }))
    .sort((a, b) => b.value - a.value);
  const largest = exposures[0]?.value ?? 0;
  const today = state.dailyRealized[dayKey(now)] ?? 0;
  const lossUsed = Math.max(0, -today);
  const breaches = state.orders.filter((o) => o.status === "rejected" && /limit|Kill|Insufficient|shorting/i.test(o.reason ?? "")).slice(0, 8);
  const L = draft ?? {
    maxOrderNotional: String(state.limits.maxOrderNotional),
    maxPositionNotional: String(state.limits.maxPositionNotional),
    maxDailyLoss: String(state.limits.maxDailyLoss),
  };

  return (
    <>
      <section aria-labelledby="paper-kill" className={cn("panel", state.killSwitch && "border-loss")}>
        <SectionHead id="paper-kill" title="Paper kill switch" eyebrow="Paper">
          {state.killSwitch ? <Badge tone="bear">Engaged</Badge> : <Badge tone="bull">Released</Badge>}
        </SectionHead>
        <div className="flex flex-col gap-3 p-4 sm:flex-row sm:items-center sm:justify-between">
          <p className="text-sm text-fg-secondary">Cancels every working paper order and blocks new ones until released. Stored in this browser.</p>
          <div className="sm:w-[240px]">
            <Switch tone="danger" checked={state.killSwitch} onChange={(on) => (on ? setConfirm(true) : setKill(false))} label="Halt paper trading" />
          </div>
        </div>
      </section>

      <section aria-labelledby="paper-limits" className="panel">
        <SectionHead id="paper-limits" title="Paper limits and exposure" eyebrow="Paper · USDT, marked to live Binance prices" />
        <dl className="grid grid-cols-2 border-b border-line text-[13px] sm:grid-cols-4">
          {[
            ["Gross exposure", formatPrice(valuation.grossExposure, 2)],
            ["Of equity", formatPercent(valuation.equity ? valuation.grossExposure / valuation.equity : 0, 1, false)],
            ["Positions", String(positions.length)],
            ["Realised today", formatSigned(today)],
          ].map(([k, v], i) => (
            <div key={k} className={cn("px-4 py-3", i % 2 === 1 && "border-l border-line", i >= 2 && "border-t border-line sm:border-t-0", i === 2 && "sm:border-l")}>
              <dt className="eyebrow">{k}</dt>
              <dd className="num mt-1 text-[15px]">{v}</dd>
            </div>
          ))}
        </dl>
        <table className="w-full text-[13px]">
          <caption className="sr-only">Limit utilisation</caption>
          <thead>
            <tr className="text-left">
              <th scope="col" className="eyebrow px-4 py-2 font-normal">Limit</th>
              <th scope="col" className="eyebrow px-4 py-2 text-right font-normal">Used</th>
              <th scope="col" className="eyebrow hidden px-4 py-2 font-normal sm:table-cell">Utilisation</th>
            </tr>
          </thead>
          <tbody>
            {[
              { label: "Largest position", used: largest, limit: state.limits.maxPositionNotional },
              { label: "Today's loss", used: lossUsed, limit: state.limits.maxDailyLoss },
            ].map((r) => (
              <tr key={r.label} className="border-t border-line">
                <th scope="row" className="px-4 py-2.5 text-left font-medium">
                  {r.label}
                  <div className="mt-1.5 sm:hidden"><Meter label={r.label} used={r.used} limit={r.limit} /></div>
                </th>
                <td className="num px-4 py-2.5 text-right">
                  {formatPrice(r.used, 2)} <span className="text-fg-muted">/ {formatPrice(r.limit, 0)}</span>
                </td>
                <td className="hidden w-[38%] px-4 py-2.5 sm:table-cell">
                  <div className="flex items-center gap-2">
                    <Meter label={r.label} used={r.used} limit={r.limit} />
                    <span className="num w-12 text-right text-fg-secondary">{formatPercent(r.limit ? r.used / r.limit : 0, 0, false)}</span>
                  </div>
                </td>
              </tr>
            ))}
          </tbody>
        </table>
        <div className="border-t border-line">
          <h3 className="eyebrow px-4 pt-3">Exposure by symbol</h3>
          {exposures.length === 0 ? (
            <p className="px-4 pb-4 pt-2 text-sm text-fg-secondary">
              No open paper positions. Place a paper order in <Link href="/app/paper" className="link">Paper Trading</Link> to see concentration here.
            </p>
          ) : (
            <ul className="ruled px-4 pb-2" aria-label="Exposure by symbol">
              {exposures.map((e) => (
                <li key={e.symbol} className="grid grid-cols-[minmax(0,1fr)_auto] items-center gap-x-3 gap-y-1 py-2 text-[13px]">
                  <span className="num font-medium">{e.symbol}</span>
                  <span className="num text-right">{formatPrice(e.value, 2)}{e.priced ? "" : <span className="text-caution"> at cost</span>}</span>
                  <div className="col-span-2"><Meter label={`${e.symbol} vs max position`} used={e.value} limit={state.limits.maxPositionNotional} /></div>
                </li>
              ))}
            </ul>
          )}
        </div>
        <form
          className="grid grid-cols-1 gap-3 border-t border-line p-4 sm:grid-cols-3"
          onSubmit={(e) => {
            e.preventDefault();
            const vals = { maxOrderNotional: Number(L.maxOrderNotional), maxPositionNotional: Number(L.maxPositionNotional), maxDailyLoss: Number(L.maxDailyLoss) };
            if (Object.values(vals).some((v) => !(v > 0))) return push({ tone: "error", title: "Limits must be positive numbers" });
            setLimits(vals);
            setDraft(null);
            push({ tone: "success", title: "Paper risk limits updated" });
          }}
        >
          <Input label="Max order notional" mono type="number" min={1} value={L.maxOrderNotional} onChange={(e) => setDraft({ ...L, maxOrderNotional: e.target.value })} />
          <Input label="Max position notional" mono type="number" min={1} value={L.maxPositionNotional} onChange={(e) => setDraft({ ...L, maxPositionNotional: e.target.value })} />
          <Input label="Max daily loss" mono type="number" min={1} value={L.maxDailyLoss} onChange={(e) => setDraft({ ...L, maxDailyLoss: e.target.value })} />
          <div className="sm:col-span-3"><Button type="submit" variant="primary" disabled={!draft}>Save paper limits</Button></div>
        </form>
      </section>

      <section aria-labelledby="paper-rejections" className="panel">
        <SectionHead id="paper-rejections" title="Recent paper rejections" eyebrow="Paper" />
        {breaches.length === 0 ? (
          <p className="px-4 py-4 text-sm text-fg-secondary">No paper order has hit a limit. Orders blocked by a limit or the kill switch are listed here.</p>
        ) : (
          <ul className="ruled">
            {breaches.map((o) => (
              <li key={o.id} className="flex flex-wrap items-baseline justify-between gap-2 px-4 py-2.5 text-[13px]">
                <span className="num font-semibold">{o.side.toUpperCase()} {o.qty} {o.symbol}</span>
                <span className="text-fg-secondary">{o.reason}</span>
              </li>
            ))}
          </ul>
        )}
      </section>

      <Modal
        open={confirm}
        onClose={() => setConfirm(false)}
        title="Engage the paper kill switch?"
        description="All working paper orders will be cancelled and new paper orders blocked until you release it."
        size="sm"
        footer={<><Button onClick={() => setConfirm(false)}>Cancel</Button><Button variant="danger" icon="power" onClick={() => { setKill(true); setConfirm(false); push({ tone: "warning", title: "Paper kill switch engaged" }); }}>Engage</Button></>}
      />
    </>
  );
}

export function RiskView() {
  const mounted = useMounted();
  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5">
      <header>
        <p className="eyebrow">Operate</p>
        <h1 className="mt-1 text-2xl font-semibold">Risk</h1>
        <p className="mt-1 max-w-3xl text-sm text-fg-secondary">
          Live limits and the live kill switch are enforced on the server before any order reaches Angel One. Paper limits apply to the paper book in this browser. Your broker&apos;s own RMS and SEBI rules apply on top.
        </p>
      </header>
      <div className="grid grid-cols-1 items-start gap-5 xl:grid-cols-2">
        <div className="flex min-w-0 flex-col gap-5">
          <LiveKillSwitch />
        </div>
        <div className="flex min-w-0 flex-col gap-5">{mounted ? <PaperRisk /> : <Skeleton className="h-64 w-full" label="Loading the paper book" />}</div>
      </div>
      <LiveAuditLog />
    </div>
  );
}
