import Link from "next/link";

export function LegalFooter() {
  return (
    <footer className="border-t border-line px-4 py-4 text-[12px] leading-relaxed text-fg-muted sm:px-6" aria-label="Legal">
      <p>
        <strong className="font-medium text-fg-secondary">Not investment advice.</strong> Backtest and paper results are
        hypothetical and don&apos;t guarantee future returns. Trading involves risk of loss. Live orders go through your own
        broker account; algorithmic orders in Indian markets are subject to SEBI rules and your broker&apos;s approval. Crypto
        data: Binance public market data. FX: ECB reference rates (daily, not tradable).{" "}
        <Link href="/legal" className="link">
          Risk disclosure
        </Link>
      </p>
    </footer>
  );
}
