"use client";
import { StatusDot, Skeleton } from "@/components/ui";
import { useAgents } from "@/lib/hooks/useAgents";

export function CommandHeader() {
  const data = useAgents();
  return (
    <header className="flex flex-wrap items-end justify-between gap-3">
      <div>
        <p className="eyebrow">TradingWave</p>
        <h1 className="mt-1 text-2xl font-semibold">Command Centre</h1>
      </div>
      <div className="flex items-center gap-2 text-[13px] text-fg-secondary">
        {data ? <StatusDot state={data.core.state} showLabel={false} /> : <Skeleton className="h-3 w-3" />}
        <span>{data?.core.headline ?? "Reading system status…"}</span>
      </div>
    </header>
  );
}
