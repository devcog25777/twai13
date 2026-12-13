import type { ReactNode } from "react";
import { cn } from "./cn";

export type Tone = "neutral" | "bull" | "bear" | "warn" | "info";

const TONE: Record<Tone, string> = {
  neutral: "text-fg-secondary border-line-strong bg-transparent",
  bull: "text-gain border-gain/40 bg-transparent",
  bear: "text-loss border-loss/40 bg-transparent",
  warn: "text-caution border-caution/40 bg-transparent",
  info: "text-info border-info/40 bg-transparent",
};

export function Badge({ tone = "neutral", children, className, title }: { tone?: Tone; children: ReactNode; className?: string; title?: string }) {
  return (
    <span
      title={title}
      className={cn(
        "inline-flex items-center gap-1 whitespace-nowrap rounded-xs border px-1.5 py-px font-mono text-[10.5px] font-medium uppercase tracking-[0.08em]",
        TONE[tone],
        className,
      )}
    >
      {children}
    </span>
  );
}
