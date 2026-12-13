import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/marketing/blocks";
import { LIVE_LINE } from "@/components/marketing/content";

export const metadata: Metadata = { title: "FAQ" };

const FAQ = [
  { q: "Do I need an account to start?", a: "No. Crypto paper trading uses Binance public data and needs no keys. Your paper book is saved in your browser." },
  { q: "What can I paper-trade?", a: "Crypto spot, long-only, in USDT, with market, limit and stop orders filled against live Binance prices." },
  { q: "How do I see Indian markets?", a: "Connect your own Angel One SmartAPI or Zerodha Kite Connect app on the server, then log in each day in Settings. Sessions end daily." },
  { q: "Where is my data stored?", a: "In your browser. There is no TradingWave database, so clearing site data clears your strategies and paper book." },
  { q: "What does the AI do?", a: "Gemini can explain a finished backtest in plain language. It doesn't generate signals or place trades. The monitors are deterministic checks, not AI." },
  { q: "How does Live work?", a: LIVE_LINE },
  { q: "Are backtest and paper results a guide to future returns?", a: "No. They are hypothetical and don't guarantee future returns. Trading involves risk of loss." },
];

export default function FaqPage() {
  return (
    <>
      <PageHeader eyebrow="FAQ" title="Questions, answered plainly." />
      <Section id="faq" eyebrow="FAQ" title="Common questions.">
        <dl className="ruled border-y border-line">
          {FAQ.map((f) => (
            <div key={f.q} className="py-4">
              <dt className="text-[15px] font-medium text-fg">{f.q}</dt>
              <dd className="mt-1 text-[14.5px] leading-relaxed text-fg-secondary">{f.a}</dd>
            </div>
          ))}
        </dl>
      </Section>
    </>
  );
}
