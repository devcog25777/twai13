"use client";
import Link from "next/link";
import { useId } from "react";
import { cn } from "@/components/ui/cn";
import { useAgentInputs } from "@/lib/hooks/useAgents";
import { WAVE_GEOMETRY, deriveWave, describeWave, segmentPath, type WaveKind } from "@/lib/wave";

const OPACITY: Record<WaveKind, number> = { calm: 0.7, swell: 1, flat: 0.45 };
const KIND_TEXT: Record<WaveKind, string> = { calm: "text-fg-secondary", swell: "text-fg", flat: "text-caution" };

/**
 * The Wave — TradingWave's signature visual. One line across Research →
 * Strategy → Backtest → Risk → Paper Execution, shaped by real status from
 * useAgents' inputs. Static under prefers-reduced-motion. The visible stage
 * list doubles as the text description; the SVG itself is decorative.
 */
export function TheWave({ className, compact = false, headingLevel = 2, title = "The Wave" }: {
  className?: string;
  compact?: boolean;
  headingLevel?: 2 | 3;
  title?: string;
}) {
  const inputs = useAgentInputs();
  const stages = deriveWave(inputs);
  const id = useId();
  const H = headingLevel === 2 ? "h2" : "h3";
  const { width, height, baseline } = WAVE_GEOMETRY;
  const w = width / stages.length;

  return (
    <figure className={cn("min-w-0", className)} aria-labelledby={`${id}-t`} aria-describedby={`${id}-d`}>
      <figcaption className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1">
        <H id={`${id}-t`} className={cn(compact ? "text-[15px] font-semibold" : "eyebrow text-fg-secondary")}>
          {title}
        </H>
        <p className="text-[12px] text-fg-muted">Shape follows live system status · flat dashes show a next step</p>
      </figcaption>
      <p id={`${id}-d`} className="sr-only">
        {describeWave(stages)}
      </p>

      <svg
        viewBox={`0 0 ${width} ${height}`}
        preserveAspectRatio="none"
        className={cn("mt-3 block w-full text-fg", compact ? "h-16 sm:h-20" : "h-20 sm:h-28")}
        aria-hidden
        focusable="false"
      >
        <line x1="0" x2={width} y1={baseline} y2={baseline} stroke="currentColor" strokeOpacity="0.08" vectorEffect="non-scaling-stroke" />
        {stages.slice(1).map((_, i) => (
          <line
            key={i}
            x1={(i + 1) * w}
            x2={(i + 1) * w}
            y1={baseline - 46}
            y2={baseline + 46}
            stroke="currentColor"
            strokeOpacity="0.1"
            vectorEffect="non-scaling-stroke"
          />
        ))}
        {stages.map((s, i) => (
          <g
            key={s.id}
            data-stage={s.id}
            data-kind={s.kind}
            className={s.kind === "swell" ? "motion-safe:animate-swell" : undefined}
            style={{ transformBox: "view-box", transformOrigin: `${i * w + w / 2}px ${baseline}px` }}
          >
            <path
              d={segmentPath(i, stages.length, s.kind)}
              fill="none"
              stroke="currentColor"
              strokeOpacity={OPACITY[s.kind]}
              strokeWidth={s.kind === "swell" ? 2 : 1.5}
              strokeLinecap="round"
              strokeDasharray={s.kind === "flat" ? "4 6" : undefined}
              vectorEffect="non-scaling-stroke"
            />
          </g>
        ))}
      </svg>

      <ol className="mt-3 grid grid-cols-1 border-t border-line sm:grid-cols-5 sm:border-t-0">
        {stages.map((s, i) => (
          <li key={s.id} className="min-w-0 border-b border-line py-2.5 sm:border-b-0 sm:border-l sm:px-3 sm:py-0 sm:first:border-l-0 sm:first:pl-0">
            <Link href={s.href} className="group block">
              <span className="flex flex-wrap items-baseline gap-x-2">
                <span className="num text-[11px] text-fg-muted">0{i + 1}</span>
                <span className="text-[13.5px] font-medium text-fg group-hover:underline">{s.label}</span>
                <span className={cn("ml-auto font-mono text-[10.5px] uppercase tracking-[0.08em] sm:ml-0 sm:basis-full lg:basis-auto", KIND_TEXT[s.kind])}>
                  {s.status}
                </span>
              </span>
              <span className="mt-0.5 block text-[12px] leading-snug text-fg-muted sm:pl-0">{s.detail}</span>
            </Link>
          </li>
        ))}
      </ol>
    </figure>
  );
}
