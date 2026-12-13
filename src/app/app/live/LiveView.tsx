"use client";
import Link from "next/link";
import { useEffect, useState } from "react";
import { Badge } from "@/components/ui";
import { LiveOrderBook, LivePositions } from "@/components/live/LiveBook";
import { LiveOrderTicket } from "@/components/live/LiveOrderTicket";
import { formatRupees } from "@/lib/format";
import { LIVE_NOT_AVAILABLE, liveAvailable, liveBlocker, useLive } from "@/lib/store/live";

/** Live trading through Angel One: ticket, order book, positions and kill-switch status. */
export function LiveView() {
  const live = useLive((s) => s.state);
  const refresh = useLive((s) => s.refresh);
  const [reloadKey, setReloadKey] = useState(0);
  useEffect(() => {
    void refresh();
  }, [refresh]);
  const blocker = liveBlocker(live);
  const canRead = blocker === null || blocker.kind === "kill_switch";
  const ks = live?.killSwitch;
  const available = liveAvailable(live);

  return (
    <div className="mx-auto flex max-w-[1600px] flex-col gap-5">
      <header className="flex flex-wrap items-end justify-between gap-3">
        <div>
          <p className="eyebrow">Trade · NSE / BSE</p>
          <h1 className="mt-1 text-2xl font-semibold">Live Trading</h1>
          <p className="mt-1 max-w-2xl text-sm text-fg-secondary">
            {available
              ? "Real orders in your own Angel One account, checked against server-side limits, confirmed in two steps and recorded in an audit log."
              : "Not available yet. Live orders stay off until the server owner switches them on and the kill switch and audit log database answer. Every live order will need a two-step confirmation and pass server-side risk limits. Use Paper Trading meanwhile."}{" "}
            Not investment advice; trading carries risk of loss.
          </p>
        </div>
        {available ? <Badge tone="bear" className="text-[11px]">Live · real money</Badge> : <Badge tone="neutral" className="text-[11px]">{LIVE_NOT_AVAILABLE}</Badge>}
      </header>

      <section aria-label="Live status" className="panel">
        <dl className="grid grid-cols-2 divide-line text-[13px] sm:grid-cols-4 sm:divide-x">
          {[
            ["Server", live ? (live.enabled ? "Live enabled" : "Live off") : "Checking"],
            ["Angel One", live ? (live.angel.connected ? `${live.angel.clientCode}${live.angel.userName ? ` · ${live.angel.userName}` : ""}` : "Not logged in") : "Checking"],
            ["Kill switch", !live?.enabled ? "Needs live setup" : ks ? (ks.engaged ? "Engaged" : "Released") : live.dbError ? "DB unreachable" : "Checking"],
            ["Max order value", live ? formatRupees(live.limits.maxOrderValue, 0) : "Checking"],
          ].map(([k, v]) => (
            <div key={k} className="min-w-0 border-b border-line px-4 py-3 sm:border-b-0">
              <dt className="eyebrow">{k}</dt>
              <dd className={`num mt-1 truncate ${k === "Kill switch" && ks?.engaged ? "text-loss" : ""}`}>{v}</dd>
            </div>
          ))}
        </dl>
      </section>

      <div className="grid grid-cols-1 items-start gap-5 lg:grid-cols-[minmax(0,1fr)_380px]">
        <div className="order-2 flex min-w-0 flex-col gap-5 lg:order-1">
          {canRead ? (
            <>
              <LiveOrderBook enabled reloadKey={reloadKey} />
              <LivePositions enabled reloadKey={reloadKey} />
            </>
          ) : (
            <section aria-labelledby="live-next" className="panel">
              <h2 id="live-next" className="border-b border-line px-4 py-3 text-[15px] font-semibold">Order book and positions</h2>
              <ol className="ruled text-sm">
                {[
                  ["1", "Server set up for live orders", live?.enabled ? "Done" : "Owner step: see the ticket for what is missing"],
                  ["2", "Logged in to Angel One", live?.angel.connected ? "Done" : "Log in with client ID, MPIN and TOTP"],
                  ["3", "Kill switch released", live?.killSwitch ? (live.killSwitch.engaged ? "Engaged: release it in Risk" : "Released") : "Checked once live is set up"],
                ].map(([n, k, v]) => (
                  <li key={n} className="flex items-baseline gap-3 px-4 py-2.5">
                    <span className="num text-[11px] text-fg-muted">0{n}</span>
                    <span className="min-w-0 flex-1 font-medium">{k}</span>
                    <span className="text-right text-[12.5px] text-fg-secondary">{v}</span>
                  </li>
                ))}
              </ol>
              <p className="border-t border-line px-4 py-3 text-[12px] text-fg-muted">
                Today&apos;s Angel One orders and positions appear here after these steps. Holdings are in{" "}
                <Link href="/app/portfolio" className="link">Portfolio</Link>; limits, the kill switch and the audit log in <Link href="/app/risk#live-kill" className="link">Risk</Link>.
              </p>
            </section>
          )}
        </div>
        <div className="order-1 lg:order-2 lg:sticky lg:top-20">
          <LiveOrderTicket onPlaced={() => setReloadKey((k) => k + 1)} />
        </div>
      </div>
    </div>
  );
}
