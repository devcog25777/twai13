import type { Metadata } from "next";
import Link from "next/link";
import { PageHeader, RuledList, Section } from "@/components/marketing/blocks";
import { MARKETS } from "@/components/marketing/content";
import { buttonClass } from "@/components/ui/Button";

export const metadata: Metadata = { title: "Markets" };

export default function MarketsPage() {
  return (
    <>
      <PageHeader eyebrow="Markets" title="Indian markets through your broker. Crypto through Binance." intro="Only what the code supports today. No data is invented or delayed on purpose; each board shows when it was last updated." />
      <Section id="coverage" eyebrow="Coverage" title="Sources.">
        <RuledList items={MARKETS.map((m) => ({ name: m.market, body: `${m.venues}. ${m.source}. ${m.note}` }))} />
        <p className="mt-4 text-[14px] text-fg-secondary">
          Paper trading covers crypto spot only, long-only, in USDT. Indian data needs a broker login each day.
        </p>
        <Link href="/app/markets" className={buttonClass("primary", "md", "mt-6")}>
          Open live markets
        </Link>
      </Section>
    </>
  );
}
