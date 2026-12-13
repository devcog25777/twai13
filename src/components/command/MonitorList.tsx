"use client";
import Link from "next/link";
import { AGENT_META, type AgentId } from "@/lib/agents";
import { useAgents } from "@/lib/hooks/useAgents";
import { Skeleton, StatusDot } from "@/components/ui";
import { AgentGlyph } from "@/components/common/AgentGlyph";
import { MONITOR_NOTE } from "@/components/marketing/site";

const IDS = Object.keys(AGENT_META) as AgentId[];

/** Monitors as a ruled list: name and role, live status, and what to do next. */
export function MonitorList({ headingLevel = 2 }: { headingLevel?: 2 | 3 }) {
  const data = useAgents();
  const H = headingLevel === 2 ? "h2" : "h3";
  return (
    <section aria-labelledby="monitors-title" className="panel">
      <header className="flex flex-wrap items-baseline justify-between gap-x-4 gap-y-1 border-b border-line px-4 py-3">
        <H id="monitors-title" className="text-[15px] font-semibold">
          Monitors
        </H>
        <p className="text-[12px] text-fg-muted">{MONITOR_NOTE}</p>
      </header>
      <ul className="ruled">
        {IDS.map((id) => {
          const a = data?.agents.find((x) => x.id === id);
          const meta = AGENT_META[id];
          return (
            <li key={id}>
              <Link
                href={meta.href}
                className="group grid grid-cols-[auto_minmax(0,1fr)] items-start gap-x-3 gap-y-1 px-4 py-3 hover:bg-surface-2 sm:grid-cols-[auto_minmax(0,14rem)_7.5rem_minmax(0,1fr)] sm:items-center"
                data-agent={id}
                data-state={a?.state ?? "loading"}
              >
                <AgentGlyph id={id} size={28} />
                <span className="min-w-0">
                  <span className="block truncate text-[13.5px] font-medium text-fg group-hover:underline">{meta.name}</span>
                  <span className="block truncate text-[12px] text-fg-muted">{meta.role}</span>
                </span>
                <span className="col-start-2 sm:col-start-auto">
                  {a ? <StatusDot state={a.state} /> : <Skeleton className="h-3.5 w-20" />}
                </span>
                <span className="col-start-2 text-[12.5px] leading-snug text-fg-secondary sm:col-start-auto">
                  {a?.summary ?? "Reading status…"}
                </span>
              </Link>
            </li>
          );
        })}
      </ul>
    </section>
  );
}
