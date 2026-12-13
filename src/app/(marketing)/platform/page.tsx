import type { Metadata } from "next";
import { CtaRow, PageHeader, RuledList, Section } from "@/components/marketing/blocks";
import { FACTS, STAGES } from "@/components/marketing/content";

export const metadata: Metadata = { title: "Platform" };

const MODULES = [
  { name: "Command Centre", body: "The Wave, stage status, monitors, market sessions, your watchlist and connection health on one screen.", href: "/app" },
  { name: "Markets", body: "Crypto, FX reference and Indian boards with symbol charts.", href: "/app/markets" },
  { name: "Strategies", body: "A rule-based builder with templates such as EMA crossovers and RSI mean reversion.", href: "/app/strategies" },
  { name: "Backtest", body: "Runs a saved strategy on real historical candles and reports the metrics.", href: "/app/backtest" },
  { name: "Research", body: "Indicator studies and correlation on real candles.", href: "/app/research" },
  { name: "Paper trading", body: "Order ticket, blotter and account for crypto spot in USDT.", href: "/app/paper" },
  { name: "Portfolio and Risk", body: "Your paper book, broker holdings, exposure and the kill switch.", href: "/app/portfolio" },
  { name: "System and Settings", body: "Feed latency and reconnects, theme, broker connection and preferences.", href: "/app/system" },
];

export default function PlatformPage() {
  return (
    <>
      <PageHeader eyebrow="Platform" title="One workspace, from idea to order." intro="TradingWave is a Next.js app. Market data comes straight from public feeds and your broker; your work is saved in your browser." />
      <Section id="stages" eyebrow="Stages" title="Research, Paper, Live.">
        <RuledList items={STAGES.map((s) => ({ name: s.name, body: s.body, href: s.href }))} numbered />
      </Section>
      <Section id="modules" eyebrow="Modules" title="What's inside.">
        <RuledList items={MODULES} />
      </Section>
      <Section id="facts" eyebrow="Good to know" title="Plain facts.">
        <ul className="ruled border-y border-line">
          {FACTS.map((f) => (
            <li key={f} className="py-3 text-[14.5px] text-fg-secondary">{f}</li>
          ))}
        </ul>
        <CtaRow className="mt-8" />
      </Section>
    </>
  );
}
