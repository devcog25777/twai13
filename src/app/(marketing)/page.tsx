import type { Metadata } from "next";
import Link from "next/link";
import { Container, CtaRow, RuledList, Section } from "@/components/marketing/blocks";
import { BROKERS, MARKETS, MONITORS, RISK_CONTROLS, STAGES } from "@/components/marketing/content";
import { MONITOR_NOTE } from "@/components/marketing/site";
import { TheWave } from "@/components/wave/TheWave";

export const metadata: Metadata = {
  title: { absolute: "TradingWave AI — Calm, precise algo trading for Indian and crypto markets" },
};

export default function Home() {
  return (
    <>
      {/* Hero */}
      <section aria-labelledby="hero-title" className="pb-12 pt-12 sm:pb-16 sm:pt-20">
        <Container>
          <p className="eyebrow">Research · Paper · Live</p>
          <h1 id="hero-title" className="mt-4 max-w-4xl font-serif text-[40px] font-normal leading-[1.05] tracking-normal sm:text-[60px] lg:text-[72px]">
            Calm, precise algo trading for Indian and crypto markets.
          </h1>
          <p className="mt-5 max-w-2xl text-[16px] leading-relaxed text-fg-secondary sm:text-[17px]">
            Research on real market data, backtest a strategy, paper-trade crypto at live prices. Live trading
            through your own Angel One account is not available yet. Every step shows its real state, and what to do next.
          </p>
          <CtaRow className="mt-8" />
        </Container>
      </section>

      {/* The Wave */}
      <section id="wave" aria-label="The Wave" className="border-t border-line py-12 sm:py-16">
        <Container>
          <div className="max-w-2xl">
            <p className="font-serif text-[22px] leading-snug text-fg sm:text-[26px]">
              One line, five stages. A gentle wave where a stage is ready, a slow swell while it works, a flat dashed line where
              it needs you.
            </p>
            <p className="mt-2 text-[14px] text-fg-muted">Read live from this browser&apos;s session: your saved strategies, jobs, paper book and price feed.</p>
          </div>
          <TheWave className="mt-8" />
        </Container>
      </section>

      <Section id="stages" eyebrow="How it works" title="Three stages." intro="Move from an idea to a paper order at your own pace. Each stage stands on its own; Live is not available yet.">
        <RuledList items={STAGES.map((s) => ({ name: s.name, body: s.body, href: s.href }))} numbered />
      </Section>

      <Section id="monitors" eyebrow="Monitors" title="Quiet watchers." intro={MONITOR_NOTE}>
        <RuledList items={MONITORS.map((m) => ({ name: m.name, body: m.body }))} />
      </Section>

      <Section id="markets" eyebrow="Markets" title="What it reads." intro="Only the markets the code supports today.">
        <ul className="ruled border-y border-line sm:hidden">
          {MARKETS.map((m) => (
            <li key={m.market} className="py-3 text-[14px]">
              <p className="font-medium text-fg">{m.market}</p>
              <p className="text-[13px] text-fg-muted">{m.venues}</p>
              <p className="mt-1 text-fg-secondary">{m.source}</p>
              <p className="text-fg-secondary">{m.note}</p>
            </li>
          ))}
        </ul>
        <div className="hidden sm:block">
          <table className="w-full border-collapse text-left text-[14px]">
            <caption className="sr-only">Supported markets and data sources</caption>
            <thead>
              <tr className="border-b border-line-strong">
                <th scope="col" className="py-2 pr-4 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-fg-muted">Market</th>
                <th scope="col" className="py-2 pr-4 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-fg-muted">Source</th>
                <th scope="col" className="py-2 font-mono text-[10.5px] font-medium uppercase tracking-[0.1em] text-fg-muted">Notes</th>
              </tr>
            </thead>
            <tbody>
              {MARKETS.map((m) => (
                <tr key={m.market} className="border-b border-line align-top">
                  <th scope="row" className="py-3 pr-4 font-normal">
                    <span className="block font-medium text-fg">{m.market}</span>
                    <span className="block text-[13px] text-fg-muted">{m.venues}</span>
                  </th>
                  <td className="py-3 pr-4 text-fg-secondary">{m.source}</td>
                  <td className="py-3 text-fg-secondary">{m.note}</td>
                </tr>
              ))}
            </tbody>
          </table>
        </div>
      </Section>

      <Section id="risk" eyebrow="Risk controls" title="Limits first." intro="Every paper order passes these checks before it can fill.">
        <RuledList items={RISK_CONTROLS} />
        <p className="mt-4 text-[14px]">
          <Link href="/risk-security" className="link">
            Risk and security in detail
          </Link>
        </p>
      </Section>

      <Section id="brokers" eyebrow="Brokers" title="Your account, your keys." intro="TradingWave connects to your own broker account. Broker secrets stay on the server.">
        <RuledList items={BROKERS} />
      </Section>

      {/* Final CTA */}
      <section aria-labelledby="cta-title" className="border-t border-line py-16 sm:py-24">
        <Container>
          <h2 id="cta-title" className="max-w-3xl font-serif text-[32px] font-normal leading-tight tracking-normal sm:text-[44px]">
            Start with paper. Take your time.
          </h2>
          <p className="mt-3 max-w-xl text-[15px] leading-relaxed text-fg-secondary">
            No account or keys needed for crypto paper trading. Your book stays in your browser.
          </p>
          <div className="mt-8">
            <Link href="/app/paper" className="inline-flex h-12 items-center justify-center rounded-md bg-accent px-6 text-[15px] font-medium text-fg-on-accent transition-colors hover:bg-accent-hover">
              Start paper trading
            </Link>
          </div>
        </Container>
      </section>
    </>
  );
}
