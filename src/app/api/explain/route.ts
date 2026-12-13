import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/brokers/route-helpers";
import { clientIp, rateLimit, readBodyCapped, sameOrigin } from "@/lib/server/rate-limit";
import { MAX_EXPLAIN_BYTES, parseExplainPayload } from "@/lib/server/explain-payload";

export const dynamic = "force-dynamic";

/**
 * Optional plain-language explanation of a backtest's metrics via Gemini.
 * Returns 503 not_configured when GEMINI_API_KEY is absent. The model only
 * receives numbers the user's own backtest produced.
 *
 * Protection: same-origin only, optional shared token (EXPLAIN_TOKEN, sent as x-explain-token),
 * JSON only, body capped at 4 KB while streaming (413), schema-validated payload, and 5 requests
 * per minute per IP (429 + Retry-After). Upstream errors are logged, never echoed to the client.
 */
export async function POST(req: NextRequest) {
  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return jsonError("GEMINI_API_KEY is not set on the server.", 503, "not_configured");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  if (!sameOrigin(req.headers)) return jsonError("Cross-origin requests are not allowed.", 403, "forbidden");
  const token = process.env.EXPLAIN_TOKEN?.trim();
  if (token && req.headers.get("x-explain-token") !== token) return jsonError("Not authorised.", 401, "unauthorised");
  const rl = rateLimit(`explain:${clientIp(req.headers)}`, 5, 60_000);
  if (!rl.ok) {
    const r = jsonError(`Too many requests. Try again in ${rl.retryAfterS}s.`, 429, "rate_limited");
    r.headers.set("Retry-After", String(rl.retryAfterS));
    return r;
  }
  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return jsonError("Content-Type must be application/json.", 415, "unsupported_media_type");
  const body = await readBodyCapped(req, MAX_EXPLAIN_BYTES);
  if (!body.ok) return jsonError("Request body is too large.", 413, "payload_too_large");
  const parsed = parseExplainPayload(body.text);
  if (!parsed.ok) return jsonError(parsed.reason, 400, "bad_request");
  const text = JSON.stringify(parsed.value);
  const prompt =
    "You are a quantitative analyst. Explain these backtest results to a retail trader in under 160 words. " +
    "Be factual, mention the main risks (drawdown, overfitting, small trade count, fees), do not give investment advice, " +
    "and do not invent numbers that are not in the data.\n\nDATA:\n" + text;
  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }] }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.error(`[explain] upstream HTTP ${res.status}`);
      return jsonError("The explanation service is unavailable right now.", 502, "llm_error");
    }
    const data = (await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] };
    const out = data.candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!out) return jsonError("Empty response from model", 502, "llm_error");
    return NextResponse.json({ text: out.slice(0, 4000), model }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(`[explain] upstream failure: ${(e as Error)?.name ?? "Error"}`);
    return jsonError("The explanation service is unavailable right now.", 502, "llm_error");
  }
}
