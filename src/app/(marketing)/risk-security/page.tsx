import type { Metadata } from "next";
import { PageHeader, RuledList, Section } from "@/components/marketing/blocks";
import { LIVE_LINE, RISK_CONTROLS } from "@/components/marketing/content";

export const metadata: Metadata = { title: "Risk & security" };

const SEBI_CIRCULAR = "https://www.sebi.gov.in/legal/circulars/feb-2025/safer-participation-of-retail-investors-in-algorithmic-trading_91614.html";

const SECURITY = [
  { name: "Secrets stay server-side", body: "Broker API keys, session tokens and the Gemini key live in server environment variables and sealed, httpOnly cookies. The status endpoint returns booleans only." },
  { name: "Your data in your browser", body: "Strategies, the paper book and settings are kept in browser storage. There is no TradingWave database." },
  { name: "Daily broker sessions", body: "Angel One sessions end at midnight IST and Kite tokens expire at 06:00 IST, so you log in each trading day." },
  { name: "Live", body: LIVE_LINE },
];

const SEBI_ITEMS = [
  "Broker-routed API access: algo orders reach the exchange only through a registered broker's API.",
  "Algo identification: each algo order is identified and tagged by the exchange.",
  "Order-per-second threshold: above a set order rate, the algo needs registration with the exchange.",
  "Static IP whitelisting for API access.",
  "Two-factor authentication for API sessions.",
  "Broker responsibility and audit trail: the broker remains responsible for algo orders and keeps an audit trail.",
];

export default function RiskSecurityPage() {
  return (
    <>
      <PageHeader eyebrow="Risk & security" title="Limits before speed." intro="How TradingWave checks orders, where your secrets live, and what still needs checking against current regulation." />
      <Section id="controls" eyebrow="Risk controls" title="Checked on every paper order.">
        <RuledList items={RISK_CONTROLS} />
      </Section>
      <Section id="security" eyebrow="Security" title="Where things live.">
        <RuledList items={SECURITY} />
      </Section>
      <Section
        id="sebi"
        eyebrow="Regulation"
        title="SEBI retail algo trading: items to verify against current official circulars."
        intro="This is a working checklist, not a statement of compliance. Each item is marked to verify against SEBI's current circulars and your broker's and exchange's implementation standards."
      >
        <ul className="ruled border-y border-line">
          {SEBI_ITEMS.map((t) => (
            <li key={t} className="flex items-start gap-3 py-3">
              <span className="mt-0.5 shrink-0 rounded-xs border border-dashed border-caution px-1.5 py-px font-mono text-[10.5px] uppercase tracking-[0.08em] text-caution">
                To verify
              </span>
              <span className="text-[14.5px] leading-relaxed text-fg-secondary">{t}</span>
            </li>
          ))}
        </ul>
        <p className="mt-4 text-[14px] text-fg-secondary">
          Source to start from:{" "}
          <a href={SEBI_CIRCULAR} className="link" target="_blank" rel="noreferrer">
            SEBI circular, 4 February 2025: Safer participation of retail investors in Algorithmic trading
          </a>
          . Later circulars have changed its timelines; check sebi.gov.in for the current position.
        </p>
      </Section>
    </>
  );
}
