"use client";
import Link from "next/link";
import { usePathname } from "next/navigation";
import { cn } from "@/components/ui/cn";
import { PROVIDER_LABEL, useBroker } from "@/lib/store/broker";
import { liveBroker, resolveMode, type Mode } from "@/lib/mode";
import { usePaper } from "@/lib/store/paper";

const STYLE: Record<Mode, string> = {
  research: "border border-line-strong text-fg-secondary",
  paper: "border border-dashed border-caution text-caution",
  live: "border border-loss bg-loss text-bg",
};

const DESCRIPTION: Record<Mode, string> = {
  research: "Research mode: data, strategies and backtests. No orders are placed.",
  paper: "Paper mode: simulated orders at live prices. No real money.",
  live: "Live mode: orders go to your broker account with real money.",
};

/** Persistent mode label in the top bar. Text, border style and fill all differ, so it never relies on colour alone. */
export function ModeBadge() {
  const pathname = usePathname();
  const status = useBroker((s) => s.status);
  const exposure = usePaper((s) => s.state.orders.some((o) => o.status === "open") || Object.values(s.state.positions).some((p) => p.qty > 0));
  const broker = liveBroker(status);
  const mode = resolveMode({ liveEnabled: broker !== null, pathname, paperExposure: exposure });
  const label = mode === "live" && broker ? `LIVE · ${PROVIDER_LABEL[broker]}` : mode.toUpperCase();
  return (
    <Link
      href={mode === "live" ? (broker === "angel" ? "/app/live" : "/app/settings#broker") : mode === "paper" ? "/app/paper" : "/app/research"}
      title={DESCRIPTION[mode]}
      aria-label={`${label}. ${DESCRIPTION[mode]}`}
      data-mode={mode}
      className={cn(
        "inline-flex h-7 shrink-0 items-center gap-1.5 rounded-xs px-2 font-mono text-[11px] font-semibold tracking-[0.12em]",
        STYLE[mode],
      )}
    >
      {mode === "live" ? <span className="h-1.5 w-1.5 rounded-full bg-bg" aria-hidden /> : null}
      {label}
    </Link>
  );
}
