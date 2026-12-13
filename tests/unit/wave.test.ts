import { describe, expect, it } from "vitest";
import type { AgentInputs } from "@/lib/agents";
import { DEFAULT_CONNECTIONS } from "@/lib/store/health";
import { WAVE_GEOMETRY, deriveWave, describeWave, segmentPath } from "@/lib/wave";

const NOW = 1_800_000_000_000;
const idleJob = { state: "idle" as const, startedAt: null, finishedAt: null, message: null };
function inputs(patch: Partial<AgentInputs> = {}): AgentInputs {
  return {
    now: NOW,
    binanceWs: { ...DEFAULT_CONNECTIONS["binance-ws"]!, status: "connected", lastMessageAt: NOW - 500, latencyMs: 120 },
    binanceRest: { ...DEFAULT_CONNECTIONS["binance-rest"]!, status: "connected" },
    ecb: { ...DEFAULT_CONNECTIONS.ecb!, status: "connected", lastMessageAt: NOW - 3600_000 },
    activeStreams: 6,
    strategies: 0,
    backtest: idleJob,
    research: idleJob,
    broker: null,
    paper: { openOrders: 0, positions: 0, unpriced: 0, killSwitch: false, dailyLossHit: false },
    ...patch,
  };
}
const kinds = (i: AgentInputs | null) => Object.fromEntries(deriveWave(i).map((s) => [s.id, s.kind]));

describe("The Wave derives each stage from real status", () => {
  it("has five stages in pipeline order", () => {
    expect(deriveWave(inputs()).map((s) => s.label)).toEqual(["Research", "Strategy", "Backtest", "Risk", "Paper Execution"]);
  });
  it("is flat everywhere before status is known", () => {
    expect(new Set(Object.values(kinds(null)))).toEqual(new Set(["flat"]));
  });
  it("no strategy → flat Strategy and Backtest with next steps", () => {
    const w = deriveWave(inputs());
    expect(w[1]!.kind).toBe("flat");
    expect(w[1]!.detail).toMatch(/start from a template/);
    expect(w[2]!.kind).toBe("flat");
  });
  it("running jobs swell; ready stages are calm", () => {
    const k = kinds(inputs({ strategies: 2, backtest: { state: "running", startedAt: NOW, finishedAt: null, message: "Fetching" } }));
    expect(k).toMatchObject({ research: "calm", strategy: "calm", backtest: "swell", risk: "calm", paper: "calm" });
  });
  it("kill switch and dead feed flatten their segments", () => {
    const k = kinds(inputs({
      binanceWs: { ...DEFAULT_CONNECTIONS["binance-ws"]!, status: "error", lastError: "closed" },
      paper: { openOrders: 0, positions: 1, unpriced: 0, killSwitch: true, dailyLossHit: false },
    }));
    expect(k.risk).toBe("flat");
    expect(k.paper).toBe("flat");
  });
  it("text description lists every stage's status", () => {
    const d = describeWave(deriveWave(inputs()));
    for (const l of ["Research", "Strategy", "Backtest", "Risk", "Paper Execution"]) expect(d).toContain(l);
  });
  it("segments meet the baseline at both ends", () => {
    for (const kind of ["calm", "swell", "flat"] as const) {
      const p = segmentPath(1, 5, kind);
      const nums = p.replace(/[ML]/g, " ").trim().split(/\s+/).map(Number);
      expect(nums[1]).toBeCloseTo(WAVE_GEOMETRY.baseline, 5);
      expect(nums[nums.length - 1]).toBeCloseTo(WAVE_GEOMETRY.baseline, 5);
    }
  });
});

import { resolveMode } from "@/lib/mode";
describe("mode badge", () => {
  it("is LIVE only when a broker session has live orders enabled", () => {
    expect(resolveMode({ liveEnabled: true, pathname: "/app/research", paperExposure: false })).toBe("live");
    expect(resolveMode({ liveEnabled: false, pathname: "/app/paper", paperExposure: false })).toBe("paper");
    expect(resolveMode({ liveEnabled: false, pathname: "/app/markets", paperExposure: true })).toBe("paper");
    expect(resolveMode({ liveEnabled: false, pathname: "/app/backtest", paperExposure: false })).toBe("research");
  });
});
