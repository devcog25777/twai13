import Link from "next/link";
import { buttonClass } from "@/components/ui/Button";
import { Icon } from "@/components/ui/Icon";
import { LogoMark, Wordmark } from "@/components/shell/Logo";
import { ThemeToggle } from "@/components/shell/ThemeToggle";
import { PUBLIC_NAV } from "./site";

/** Public header. The phone menu is a native <details> disclosure: no script needed. */
export function SiteHeader() {
  return (
    <header className="sticky top-0 z-30 border-b border-line bg-bg/90 backdrop-blur">
      <div className="mx-auto flex h-14 max-w-6xl items-center gap-4 px-4 sm:px-6">
        <Link href="/" className="flex items-center gap-2">
          <LogoMark size={24} />
          <Wordmark />
        </Link>
        <nav aria-label="Site" className="ml-6 hidden lg:block">
          <ul className="flex items-center gap-6 text-[13.5px] text-fg-secondary">
            {PUBLIC_NAV.map((n) => (
              <li key={n.href}>
                <Link href={n.href} className="hover:text-fg">
                  {n.label}
                </Link>
              </li>
            ))}
          </ul>
        </nav>
        <div className="ml-auto flex items-center gap-2">
          <ThemeToggle />
          <Link href="/app" className={buttonClass("outline", "sm", "hidden sm:inline-flex")}>
            Open Command Centre
          </Link>
          <details className="group relative lg:hidden">
            <summary
              className="flex h-8 w-8 cursor-pointer list-none items-center justify-center rounded-md text-fg-secondary hover:bg-surface-2 hover:text-fg [&::-webkit-details-marker]:hidden"
              aria-label="Menu"
            >
              <Icon name="menu" size={18} />
            </summary>
            <nav
              aria-label="Site menu"
              className="absolute right-0 top-10 w-64 rounded-md border border-line-strong bg-surface-1 p-2 shadow-lg"
            >
              <ul className="ruled">
                {PUBLIC_NAV.map((n) => (
                  <li key={n.href}>
                    <Link href={n.href} className="block px-3 py-2.5 text-sm text-fg-secondary hover:text-fg">
                      {n.label}
                    </Link>
                  </li>
                ))}
                <li>
                  <Link href="/app" className="block px-3 py-2.5 text-sm font-medium text-accent-text">
                    Open Command Centre
                  </Link>
                </li>
              </ul>
            </nav>
          </details>
        </div>
      </div>
    </header>
  );
}
