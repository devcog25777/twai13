"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { Icon } from "@/components/ui/Icon";
import { useEffect } from "react";
import { LIVE_NOT_AVAILABLE, liveAvailable, useLive } from "@/lib/store/live";
import { LogoMark, Wordmark } from "./Logo";
import { NAV, isActive } from "./nav";

const GROUPS = ["Command", "Trade", "Analyse", "Operate"] as const;

/** Icon rail on tablet (md), full sidebar on laptop+ (lg). Hidden on mobile. */
export function Sidebar() {
  const pathname = usePathname();
  const liveState = useLive((s) => s.state);
  const refreshLive = useLive((s) => s.refresh);
  useEffect(() => {
    if (!useLive.getState().state) void refreshLive();
  }, [refreshLive]);
  const liveOn = liveAvailable(liveState);
  return (
    <aside className="sticky top-0 hidden h-dvh shrink-0 flex-col border-r border-line bg-bg md:flex md:w-[72px] lg:w-sidebar">
      <div className="flex h-topbar items-center gap-2.5 border-b border-line px-5 md:justify-center md:px-0 lg:justify-start lg:px-5">
        <LogoMark />
        <span className="hidden lg:inline">
          <Wordmark />
        </span>
      </div>
      <nav aria-label="Primary" className="flex-1 overflow-y-auto px-3 py-4">
        {GROUPS.map((g) => (
          <div key={g} className="mb-4">
            <p className="eyebrow mb-1 hidden px-2.5 lg:block">{g}</p>
            <ul className="flex flex-col gap-0.5">
              {NAV.filter((n) => n.group === g).map((n) => {
                const active = isActive(pathname, n.href);
                return (
                  <li key={n.href}>
                    <Link
                      href={n.href}
                      aria-current={active ? "page" : undefined}
                      title={n.label}
                      className={cn(
                        "group relative flex h-9 items-center gap-3 rounded-sm px-2.5 text-[13.5px] transition-colors duration-fast md:justify-center lg:justify-start",
                        active ? "bg-surface-2 font-medium text-fg" : "text-fg-secondary hover:bg-surface-1 hover:text-fg",
                      )}
                    >
                      {active ? (
                        <span className="absolute left-0 top-1.5 h-6 w-[2px] bg-accent" aria-hidden />
                      ) : null}
                      <Icon name={n.icon} size={17} className={active ? "text-fg" : "text-fg-muted group-hover:text-fg-secondary"} />
                      <span className="md:sr-only lg:not-sr-only">{n.label}</span>
                      {n.href === "/app/live" && !liveOn ? (
                        <span className="ml-auto hidden font-mono text-[10px] uppercase tracking-[0.08em] text-fg-muted lg:inline">{LIVE_NOT_AVAILABLE}</span>
                      ) : null}
                    </Link>
                  </li>
                );
              })}
            </ul>
          </div>
        ))}
      </nav>
      <div className="hidden border-t border-line p-4 lg:block">
        <p className="text-[11px] leading-relaxed text-fg-muted">
          Research and paper trading on real data.{" "}
          {liveOn ? "Live is switched on for your own Angel One account." : "Live trading: not available yet on this server."}
        </p>
      </div>
    </aside>
  );
}
