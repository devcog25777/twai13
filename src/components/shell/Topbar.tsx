"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { DropdownMenu } from "@/components/ui/Dropdown";
import { StatusDot, type DotState } from "@/components/ui/StatusDot";
import { DEFAULT_TZ, TIMEZONES, formatAge, formatTime, tzLabel } from "@/lib/format";
import { useMounted, useNow } from "@/lib/hooks/useNow";
import { useHealth } from "@/lib/store/health";
import { useSettings } from "@/lib/store/settings";
import { LogoMark } from "./Logo";
import { ModeBadge } from "./ModeBadge";
import { NAV, isActive } from "./nav";
import { ThemeToggle } from "./ThemeToggle";

function FeedPill() {
  const ws = useHealth((s) => s.connections["binance-ws"]!);
  const now = useNow(1000);
  const age = now && ws.lastMessageAt ? now - ws.lastMessageAt : null;
  let state: DotState = "idle";
  let text = "Feed waiting";
  if (ws.status === "connecting") {
    state = "connecting";
    text = "Connecting";
  } else if (ws.status === "error" || ws.status === "disconnected") {
    state = "error";
    text = "Feed down";
  } else if (age !== null && age <= 10_000) {
    state = "connected";
    text = `Live · ${formatAge(age)}`;
  } else if (age !== null) {
    state = "degraded";
    text = `Stale · ${formatAge(age)}`;
  }
  return (
    <Link
      href="/app/system"
      className="hidden h-8 items-center rounded-sm px-2 hover:bg-surface-2 sm:inline-flex"
      aria-label={`Market data: ${text}. Open system health`}
    >
      <StatusDot state={state} label={text} />
    </Link>
  );
}

function Clock() {
  const now = useNow(1000);
  const mounted = useMounted();
  const storedTz = useSettings((s) => s.tz);
  const tz = mounted ? storedTz : DEFAULT_TZ;
  const setTz = useSettings((s) => s.setTz);
  return (
    <DropdownMenu
      label={`Display timezone: ${tzLabel(tz)}`}
      trigger={
        <span className="num min-w-[92px] text-[12.5px] text-fg" suppressHydrationWarning>
          {now ? formatTime(now, tz) : <span className="text-fg-muted">Clock…</span>}
        </span>
      }
      items={TIMEZONES.map((t) => ({
        id: t.id,
        label: `${t.label} · ${t.id}`,
        selected: t.id === tz,
        onSelect: () => setTz(t.id),
      }))}
    />
  );
}

export function Topbar() {
  const pathname = usePathname();
  const current = NAV.find((n) => isActive(pathname, n.href));
  return (
    <header className="sticky top-0 z-30 flex h-topbar items-center gap-3 border-b border-line bg-bg/95 px-3 backdrop-blur sm:px-5">
      <Link href="/app" className="flex items-center md:hidden" aria-label="TradingWave AI — Command Centre">
        <LogoMark size={26} />
      </Link>
      <p className="min-w-0 truncate text-[14.5px] font-medium text-fg">{current?.label ?? "TradingWave AI"}</p>
      <ModeBadge />
      <div className="ml-auto flex items-center gap-1 sm:gap-2">
        <FeedPill />
        <Clock />
        <ThemeToggle />
      </div>
    </header>
  );
}
