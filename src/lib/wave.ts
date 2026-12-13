/**
 * The Wave: TradingWave's pipeline drawn as one line across five stages.
 * Each stage's shape is derived from the same real subsystem inputs as the
 * monitors (see agents.ts). Nothing here is simulated.
 *
 *  calm  — connected or ready: a gentle wave
 *  swell — processing: a larger, slow swell
 *  flat  — not configured, idle, degraded or error: a flat dashed segment
 *          with a short next-step label
 */
import { deriveMarketData, type AgentInputs } from "@/lib/agents";

export type WaveStageId = "research" | "strategy" | "backtest" | "risk" | "paper";
export type WaveKind = "calm" | "swell" | "flat";

export interface WaveStage {
  id: WaveStageId;
  label: string;
  kind: WaveKind;
  /** One or two words, e.g. "Ready", "Running", "Not set up". */
  status: string;
  /** What is happening, or the next step when the segment is flat. */
  detail: string;
  href: string;
}

export const WAVE_STAGES: { id: WaveStageId; label: string; href: string }[] = [
  { id: "research", label: "Research", href: "/app/research" },
  { id: "strategy", label: "Strategy", href: "/app/strategies" },
  { id: "backtest", label: "Backtest", href: "/app/backtest" },
  { id: "risk", label: "Risk", href: "/app/risk" },
  { id: "paper", label: "Paper Execution", href: "/app/paper" },
];

const meta = (id: WaveStageId) => WAVE_STAGES.find((s) => s.id === id)!;
const stage = (id: WaveStageId, kind: WaveKind, status: string, detail: string): WaveStage => ({ ...meta(id), kind, status, detail });

const plural = (n: number, one: string, many = `${one}s`) => `${n} ${n === 1 ? one : many}`;

export function deriveWave(i: AgentInputs | null): WaveStage[] {
  if (!i) return WAVE_STAGES.map((s) => stage(s.id, "flat", "Checking", "Reading system status…"));

  const research =
    i.research.state === "running"
      ? stage("research", "swell", "Running", i.research.message ?? "Running a study on real candles")
      : i.research.state === "error"
        ? stage("research", "flat", "Failed", "Last study failed: run it again in Research")
        : i.binanceRest.status === "error"
          ? stage("research", "flat", "Offline", "Market data unreachable: retrying")
          : stage("research", "calm", "Ready", "Quant tools on real candles");

  const strategy =
    i.strategies > 0
      ? stage("strategy", "calm", "Ready", `${plural(i.strategies, "strategy", "strategies")} saved in this browser`)
      : stage("strategy", "flat", "Not set up", "No strategy yet: start from a template");

  const backtest =
    i.backtest.state === "running"
      ? stage("backtest", "swell", "Running", i.backtest.message ?? "Simulating on historical candles")
      : i.backtest.state === "error"
        ? stage("backtest", "flat", "Failed", "Last run failed: check the strategy and retry")
        : i.strategies === 0
          ? stage("backtest", "flat", "Waiting", "Needs a saved strategy first")
          : stage("backtest", "calm", "Ready", "Runs on real historical candles");

  const p = i.paper;
  const risk = p.killSwitch
    ? stage("risk", "flat", "Halted", "Kill switch on: release it in Risk")
    : p.dailyLossHit
      ? stage("risk", "flat", "Halted", "Daily loss limit reached: resets next day")
      : p.positions + p.openOrders > 0
        ? stage("risk", "calm", "Watching", `${plural(p.positions, "position")}, ${plural(p.openOrders, "open order")}`)
        : stage("risk", "calm", "Armed", "Limits apply from your first paper order");

  const market = deriveMarketData(i);
  const paper =
    market.state === "connected"
      ? p.openOrders > 0
        ? stage("paper", "swell", "Matching", `${plural(p.openOrders, "open order")} at live prices`)
        : stage("paper", "calm", "Live prices", "Fills at live Binance spot prices")
      : market.state === "processing"
        ? stage("paper", "swell", "Connecting", "Opening the Binance price stream")
        : market.state === "error"
          ? stage("paper", "flat", "Offline", "Price feed down: reconnecting")
          : market.state === "degraded"
            ? stage("paper", "flat", "Stale", "Price feed quiet: waiting for ticks")
            : stage("paper", "flat", "Waiting", "Price feed not started: open Markets");

  return [research, strategy, backtest, risk, paper];
}

/** Plain-language description for assistive tech. */
export function describeWave(stages: WaveStage[]): string {
  return `Pipeline status. ${stages.map((s) => `${s.label}: ${s.status}, ${s.detail}.`).join(" ")}`;
}

export const WAVE_GEOMETRY = { width: 1000, height: 120, baseline: 60, samples: 48 } as const;
const AMPLITUDE: Record<WaveKind, number> = { calm: 15, swell: 40, flat: 0 };
const CYCLES: Record<WaveKind, number> = { calm: 2, swell: 1, flat: 0 };

/**
 * SVG path for one segment. A windowed sine (sin·sin) meets the baseline with
 * zero slope at both ends, so neighbouring segments join without a kink.
 */
export function segmentPath(index: number, count: number, kind: WaveKind): string {
  const { width, baseline, samples } = WAVE_GEOMETRY;
  const w = width / count;
  const x0 = index * w;
  if (kind === "flat") return `M${x0.toFixed(1)} ${baseline} L${(x0 + w).toFixed(1)} ${baseline}`;
  const a = AMPLITUDE[kind];
  const k = CYCLES[kind];
  const pts: string[] = [];
  for (let n = 0; n <= samples; n++) {
    const t = n / samples;
    const y = baseline - a * Math.sin(2 * Math.PI * k * t) * Math.sin(Math.PI * t);
    pts.push(`${(x0 + t * w).toFixed(1)} ${y.toFixed(2)}`);
  }
  return `M${pts.join(" L")}`;
}
