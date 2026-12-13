/**
 * The "agents" (shown to users as monitors) are TradingWave's subsystems.
 * Monitors watch TradingWave's systems. They don't place trades. Their status is DERIVED from real
 * subsystem health — feed messages, configured credentials, running jobs,
 * paper-book state. There is no simulated activity: if nothing is happening,
 * an agent says idle.
 */
import type { ConnectionHealth } from "@/lib/store/health";
import type { Job } from "@/lib/store/activity";
import { formatAge } from "@/lib/format";

export type AgentId =
  | "market"
  | "strategy"
  | "backtest"
  | "execution"
  | "risk"
  | "research"
  | "portfolio"
  | "system";

export type AgentState = "idle" | "processing" | "connected" | "degraded" | "error" | "not_configured";

export interface AgentStatus {
  id: AgentId;
  name: string;
  role: string;
  state: AgentState;
  summary: string;
  href: string;
}

export interface AgentInputs {
  now: number;
  binanceWs: ConnectionHealth;
  binanceRest: ConnectionHealth;
  ecb: ConnectionHealth;
  activeStreams: number;
  strategies: number;
  backtest: Job;
  research: Job;
  broker: { configured: boolean; connected: boolean; liveOrdersEnabled: boolean; provider?: string | null } | null;
  paper: {
    openOrders: number;
    positions: number;
    unpriced: number;
    killSwitch: boolean;
    dailyLossHit: boolean;
  };
}

export const AGENT_META: Record<AgentId, { name: string; role: string; href: string }> = {
  market: { name: "Market Data monitor", role: "Live price feeds", href: "/app/markets" },
  strategy: { name: "Strategy monitor", role: "Saved strategies", href: "/app/strategies" },
  backtest: { name: "Backtest monitor", role: "Historical simulation", href: "/app/backtest" },
  execution: { name: "Execution monitor", role: "Broker connectivity", href: "/app/settings" },
  risk: { name: "Risk monitor", role: "Paper risk limits", href: "/app/risk" },
  research: { name: "Research monitor", role: "Quant tools", href: "/app/research" },
  portfolio: { name: "Portfolio monitor", role: "Paper positions", href: "/app/portfolio" },
  system: { name: "System monitor", role: "Uptime & recovery", href: "/app/system" },
};

export const FEED_STALE_MS = 10_000;
const ECB_STALE_MS = 4 * 86400_000; // fixings skip weekends/holidays

function agent(id: AgentId, state: AgentState, summary: string): AgentStatus {
  return { id, ...AGENT_META[id], state, summary };
}

export function deriveMarketData(i: AgentInputs): AgentStatus {
  const ws = i.binanceWs;
  const age = ws.lastMessageAt ? i.now - ws.lastMessageAt : null;
  const lag = ws.latencyMs !== null ? ` · lag ${Math.round(ws.latencyMs)} ms` : "";
  if (ws.status === "connecting") return agent("market", "processing", `Connecting to ${host(ws.endpoint)}`);
  if (ws.status === "error" || ws.status === "disconnected")
    return agent("market", "error", ws.lastError ?? "Binance stream disconnected — retrying");
  if (age !== null && age <= FEED_STALE_MS)
    return agent("market", "connected", `${i.activeStreams} live stream${i.activeStreams === 1 ? "" : "s"} · last msg ${formatAge(age)} ago${lag}`);
  if (age !== null) return agent("market", "degraded", `Stream quiet for ${formatAge(age)}`);
  return agent("market", "idle", "Price feed idle: open Markets to start live streams");
}

export function deriveSystem(i: AgentInputs): AgentStatus {
  const checks: { name: string; ok: boolean; bad: boolean }[] = [];
  const wsAge = i.binanceWs.lastMessageAt ? i.now - i.binanceWs.lastMessageAt : Infinity;
  checks.push({
    name: "Binance stream",
    ok: i.binanceWs.status === "connected" && wsAge <= FEED_STALE_MS,
    bad: i.binanceWs.status === "error" || i.binanceWs.status === "disconnected",
  });
  checks.push({ name: "Binance REST", ok: i.binanceRest.status === "connected", bad: i.binanceRest.status === "error" });
  const ecbAge = i.ecb.lastMessageAt ? i.now - i.ecb.lastMessageAt : Infinity;
  checks.push({ name: "ECB rates", ok: i.ecb.status === "connected" && ecbAge < ECB_STALE_MS, bad: i.ecb.status === "error" });
  const ok = checks.filter((c) => c.ok).length;
  const bad = checks.filter((c) => c.bad);
  if (ok === checks.length) return agent("system", "connected", `${ok}/${checks.length} data connections healthy`);
  if (bad.length === checks.length) return agent("system", "error", "All data connections down — auto-reconnecting");
  if (bad.length > 0) return agent("system", "degraded", `${bad.map((b) => b.name).join(", ")} failing · ${ok}/${checks.length} healthy`);
  if (ok === 0) return agent("system", "processing", "Running first health checks");
  return agent("system", "degraded", `${ok}/${checks.length} data connections healthy`);
}

export function deriveExecution(i: AgentInputs): AgentStatus {
  if (!i.broker) return agent("execution", "processing", "Checking broker configuration");
  if (!i.broker.configured) return agent("execution", "not_configured", "No broker connected: add Angel One or Kite keys on the server. Paper trading works without one");
  const name = i.broker.provider === "angel" ? "Angel One" : "Kite";
  if (!i.broker.connected) return agent("execution", "degraded", `${name} not connected: log in (session ends daily)`);
  return agent(
    "execution",
    "connected",
    i.broker.liveOrdersEnabled ? `${name} session active · live orders ENABLED` : `${name} session active · live orders disabled`,
  );
}

export function deriveRisk(i: AgentInputs): AgentStatus {
  const p = i.paper;
  if (p.killSwitch) return agent("risk", "degraded", "Kill switch engaged — paper orders blocked");
  if (p.dailyLossHit) return agent("risk", "degraded", "Daily loss limit reached");
  if (p.positions === 0 && p.openOrders === 0) return agent("risk", "idle", "No paper exposure yet: limits apply from your first order");
  if (p.unpriced > 0) return agent("risk", "degraded", `${p.unpriced} position(s) without a fresh price`);
  return agent("risk", "connected", `Watching ${p.positions} position(s), ${p.openOrders} open order(s)`);
}

export function derivePortfolio(i: AgentInputs): AgentStatus {
  const p = i.paper;
  if (p.positions === 0) return agent("portfolio", "idle", "No positions yet: start paper trading");
  if (p.unpriced > 0) return agent("portfolio", "degraded", `${p.unpriced} position(s) marked at cost (no live price)`);
  return agent("portfolio", "connected", `Marking ${p.positions} position(s) to live prices`);
}

function jobAgent(id: "backtest" | "research", job: Job, idleText: string, now: number): AgentStatus {
  if (job.state === "running") return agent(id, "processing", job.message ?? "Working");
  if (job.state === "error") return agent(id, "error", job.message ?? "Last run failed");
  if (job.state === "done" && job.finishedAt)
    return agent(id, "idle", `${job.message ?? "Last run complete"} · ${formatAge(now - job.finishedAt)} ago`);
  return agent(id, "idle", idleText);
}

export function deriveAgents(i: AgentInputs): AgentStatus[] {
  return [
    deriveMarketData(i),
    agent(
      "strategy",
      "idle",
      i.strategies === 0 ? "No strategy yet: start from a template" : `${i.strategies} strateg${i.strategies === 1 ? "y" : "ies"} saved in this browser`,
    ),
    jobAgent("backtest", i.backtest, "Ready · runs on real Binance candles", i.now),
    deriveExecution(i),
    deriveRisk(i),
    jobAgent("research", i.research, "Ready · tools run on real candles", i.now),
    derivePortfolio(i),
    deriveSystem(i),
  ];
}

export interface CoreStatus {
  state: AgentState;
  headline: string;
  counts: Record<AgentState, number>;
}

/** The Core is healthy only when its data foundation is; otherwise it reports the worst real condition. */
export function deriveCore(agents: AgentStatus[]): CoreStatus {
  const counts: Record<AgentState, number> = { idle: 0, processing: 0, connected: 0, degraded: 0, error: 0, not_configured: 0 };
  for (const a of agents) counts[a.state]++;
  const market = agents.find((a) => a.id === "market");
  const system = agents.find((a) => a.id === "system");
  let state: AgentState = "connected";
  let headline = "Data connections healthy";
  if (market?.state === "error" || system?.state === "error") {
    state = "error";
    headline = "Market data unavailable — recovery in progress";
  } else if (market?.state === "processing" || system?.state === "processing") {
    state = "processing";
    headline = "Bringing data connections online";
  } else if (counts.degraded > 0 || counts.error > 0) {
    state = "degraded";
    headline = `${counts.degraded + counts.error} subsystem(s) need attention`;
  } else if (market?.state === "idle") {
    state = "idle";
    headline = "Price feed idle: open Markets to start live streams";
  }
  return { state, headline, counts };
}

function host(url: string | null): string {
  if (!url) return "feed";
  try {
    return new URL(url).host;
  } catch {
    return url;
  }
}
