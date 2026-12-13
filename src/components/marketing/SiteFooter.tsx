import Link from "next/link";
import { Wordmark } from "@/components/shell/Logo";
import { DISCLAIMERS, FOOTER_NAV } from "./site";

export function SiteFooter() {
  return (
    <footer className="border-t border-line" aria-label="Site footer">
      <div className="mx-auto grid max-w-6xl gap-8 px-4 py-10 sm:px-6 md:grid-cols-[1fr_2fr]">
        <div>
          <Wordmark />
          <p className="mt-2 max-w-xs text-[13px] leading-relaxed text-fg-muted">
            Research, backtesting and paper trading on real market data. Live through your own broker account.
          </p>
        </div>
        <nav aria-label="Footer">
          <ul className="grid grid-cols-2 gap-x-6 gap-y-2 text-[13px] sm:grid-cols-3">
            {FOOTER_NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="text-fg-secondary hover:text-fg">
                  {n.label}
                </Link>
              </li>
            ))}
            <li>
              <Link href="/app" className="text-fg-secondary hover:text-fg">
                Command Centre
              </Link>
            </li>
          </ul>
        </nav>
      </div>
      <div className="border-t border-line">
        <ul className="mx-auto flex max-w-6xl flex-col gap-1 px-4 py-5 text-[12.5px] text-fg-secondary sm:flex-row sm:flex-wrap sm:gap-x-6 sm:px-6">
          {DISCLAIMERS.map((d) => (
            <li key={d}>{d}</li>
          ))}
        </ul>
      </div>
    </footer>
  );
}
