/** Validates the /api/explain body: backtest metrics only, bounded sizes. Pure, unit-tested. */
export interface ExplainPayload {
  strategy: Record<string, unknown>;
  period: Record<string, unknown>;
  metrics: Record<string, number | null>;
}

export const MAX_EXPLAIN_BYTES = 4000;

const isObj = (v: unknown): v is Record<string, unknown> => typeof v === "object" && v !== null && !Array.isArray(v);

function shortStrings(v: unknown, depth = 0): boolean {
  if (depth > 3) return false;
  if (typeof v === "string") return v.length <= 200;
  if (typeof v === "number" || typeof v === "boolean" || v === null || v === undefined) return true;
  if (Array.isArray(v)) return v.length <= 20 && v.every((x) => shortStrings(x, depth + 1));
  if (isObj(v)) return Object.keys(v).length <= 30 && Object.values(v).every((x) => shortStrings(x, depth + 1));
  return false;
}

export function parseExplainPayload(raw: string): { ok: true; value: ExplainPayload } | { ok: false; reason: string } {
  if (Buffer.byteLength(raw, "utf8") > MAX_EXPLAIN_BYTES) return { ok: false, reason: "Payload too large" };
  let v: unknown;
  try {
    v = JSON.parse(raw);
  } catch {
    return { ok: false, reason: "Invalid JSON" };
  }
  if (!isObj(v) || !isObj(v.strategy) || !isObj(v.period) || !isObj(v.metrics)) return { ok: false, reason: "Expected strategy, period and metrics" };
  const extra = Object.keys(v).filter((k) => !["strategy", "period", "metrics"].includes(k));
  if (extra.length) return { ok: false, reason: `Unexpected fields: ${extra.join(", ")}` };
  if (!Object.values(v.metrics).every((x) => x === null || (typeof x === "number" && Number.isFinite(x))))
    return { ok: false, reason: "Metrics must be numbers" };
  if (!shortStrings(v.strategy) || !shortStrings(v.period)) return { ok: false, reason: "Fields too long" };
  return { ok: true, value: v as unknown as ExplainPayload };
}
