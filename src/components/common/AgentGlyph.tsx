import type { AgentId } from "@/lib/agents";
import { Icon, type IconName } from "@/components/ui/Icon";

/** Monitors are drawn in ink, not colour: the accent is reserved for action and focus. */
export const AGENT_VISUAL: Record<AgentId | "core", { icon: IconName }> = {
  core: { icon: "hexagon" },
  market: { icon: "pulse" },
  strategy: { icon: "branches" },
  backtest: { icon: "history" },
  execution: { icon: "bolt" },
  risk: { icon: "shield" },
  research: { icon: "flask" },
  portfolio: { icon: "pie" },
  system: { icon: "cpu" },
};

export function AgentGlyph({ id, size = 32 }: { id: AgentId | "core"; size?: number }) {
  return (
    <span
      aria-hidden
      className="inline-flex shrink-0 items-center justify-center rounded-sm border border-line text-fg-secondary"
      style={{ width: size, height: size }}
    >
      <Icon name={AGENT_VISUAL[id].icon} size={Math.round(size * 0.5)} />
    </span>
  );
}
