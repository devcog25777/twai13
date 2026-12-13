import type { Metadata } from "next";
import { PageHeader, Section } from "@/components/marketing/blocks";

export const metadata: Metadata = { title: "Legal & risk disclosure" };

const DISCLOSURE = [
  { h: "Not investment advice", p: "TradingWave AI is software for research, backtesting and paper trading. Nothing on this site or in the app is investment, tax or legal advice, or a recommendation to buy or sell any security, derivative or crypto asset." },
  { h: "Hypothetical results", p: "Backtest and paper results are hypothetical and don't guarantee future returns. They are simulated with assumptions about fills, slippage and fees that may differ from real trading, and they benefit from hindsight." },
  { h: "Risk of loss", p: "Trading involves risk of loss, including loss of more than you expect in fast or illiquid markets. Only trade with money you can afford to lose." },
  { h: "Your broker, your responsibility", p: "Live orders are placed in your own broker account using your own API credentials. Your broker's terms, charges and risk systems apply. Algorithmic orders in Indian markets are subject to SEBI regulation and your broker's and exchange's approval." },
  { h: "Data", p: "Crypto data is Binance public market data. FX rates are ECB reference rates via Frankfurter, published daily and not tradable. Indian market data comes from your broker's API. Data can be delayed, incomplete or wrong; check it before acting." },
  { h: "Storage", p: "Your strategies, paper book and settings are stored in your browser. Broker secrets are kept on the server and never sent to your browser." },
  { h: "No warranty", p: "The software is provided as is, without warranty of any kind. Availability of third-party data and broker APIs is outside TradingWave's control." },
];

export default function LegalPage() {
  return (
    <>
      <PageHeader eyebrow="Legal" title="Risk disclosure and disclaimers." intro="Please read this before using TradingWave AI." />
      <Section id="disclosure" eyebrow="Disclosure" title="The short version: not advice, hypothetical results, real risk.">
        <div className="ruled border-y border-line">
          {DISCLOSURE.map((d) => (
            <section key={d.h} aria-label={d.h} className="py-4">
              <h3 className="text-[15px] font-medium">{d.h}</h3>
              <p className="mt-1 text-[14.5px] leading-relaxed text-fg-secondary">{d.p}</p>
            </section>
          ))}
        </div>
      </Section>
    </>
  );
}
