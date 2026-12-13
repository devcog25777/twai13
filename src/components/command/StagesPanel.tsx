"use client";
import Link from "next/link";
import { Badge, type Tone } from "@/components/ui";
import { Icon } from "@/components/ui/Icon";
import { PROVIDER_LABEL, useBroker } from "@/lib/store/broker";

interface Row {
  n: string;
  name: string;
  detail: string;
  href: string;
  badge: { label: string; tone: Tone };
}

/** Research → Paper → Live, with the real state of each and the next step. */
export function StagesPanel() {
  const status = useBroker((s) => s.status);
  const india = status?.india;
  const broker = india?.provider ? PROVIDER_LABEL[india.provider] : "Angel One";

  const live: Row = !status
    ? { n: "03", name: "Live", detail: "Checking broker connection…", href: "/app/settings#broker", badge: { label: "Checking", tone: "neutral" } }
    : !india?.configured
      ? { n: "03", name: "Live", detail: "No broker connected: add Angel One SmartAPI keys on the server", href: "/app/settings#broker", badge: { label: "Set up", tone: "neutral" } }
      : !india.connected
        ? { n: "03", name: "Live", detail: `${broker} not connected: log in (session ends daily)`, href: india.provider === "kite" ? "/app/settings#broker" : "/app/settings#angel-login", badge: { label: "Log in", tone: "warn" } }
        : india.liveOrdersEnabled
          ? { n: "03", name: "Live", detail: `${broker} session active · live orders enabled on the server`, href: "/app/settings#broker", badge: { label: "Live", tone: "bear" } }
          : { n: "03", name: "Live", detail: `${broker} session active · live orders are switched off on the server`, href: "/app/settings#broker", badge: { label: "Orders off", tone: "info" } };

  const rows: Row[] = [
    { n: "01", name: "Research", detail: "Backtests and quant tools on real candles", href: "/app/research", badge: { label: "Ready", tone: "neutral" } },
    { n: "02", name: "Paper", detail: "Crypto spot, long-only, in USDT · fills at live Binance prices", href: "/app/paper", badge: { label: "Ready", tone: "neutral" } },
    live,
  ];

  return (
    <section aria-labelledby="stages-title" className="panel">
      <header className="border-b border-line px-4 py-3">
        <h2 id="stages-title" className="text-[15px] font-semibold">
          Stages
        </h2>
      </header>
      <ol className="ruled">
        {rows.map((r) => (
          <li key={r.n}>
            <Link href={r.href} className="group flex items-start gap-3 px-4 py-3 hover:bg-surface-2">
              <span className="num mt-0.5 text-[11px] text-fg-muted">{r.n}</span>
              <span className="min-w-0 flex-1">
                <span className="flex flex-wrap items-center gap-2">
                  <span className="text-[13.5px] font-medium text-fg group-hover:underline">{r.name}</span>
                  <Badge tone={r.badge.tone}>{r.badge.label}</Badge>
                </span>
                <span className="mt-0.5 block text-[12.5px] text-fg-secondary">{r.detail}</span>
              </span>
              <Icon name="chevronRight" size={16} className="mt-0.5 text-fg-muted" />
            </Link>
          </li>
        ))}
      </ol>
    </section>
  );
}
