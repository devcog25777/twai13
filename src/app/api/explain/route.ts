import { NextResponse, type NextRequest } from "next/server";
import { jsonError } from "@/lib/brokers/route-helpers";
import { buildExplainPrompt, EXPLAIN_MAX_BODY_BYTES, explainLimiter, parseExplainPayload } from "@/lib/server/explain-payload";
import { clientIp, isSameOrigin, readBodyCapped } from "@/lib/server/request-guard";

export const dynamic = "force-dynamic";

/**
 * Optional plain-language explanation of a backtest's metrics via Gemini.
 * Guarded: same-origin only, rate-limited per IP, JSON ≤ 8 KB, strict schema, prompt ≤ 4,000 chars.
 * Upstream errors are logged server-side and never echoed; the API key is only sent to Google.
 */
export async function POST(req: NextRequest) {
  if (!isSameOrigin(req)) return jsonError("Cross-origin requests are not allowed.", 403, "forbidden");

  const rl = explainLimiter.take(clientIp(req));
  if (!rl.ok) {
    return NextResponse.json(
      { error: { message: `Too many requests. Try again in ${rl.retryAfterSec}s.`, code: "rate_limited" } },
      { status: 429, headers: { "Retry-After": String(rl.retryAfterSec), "Cache-Control": "no-store" } },
    );
  }

  if (!(req.headers.get("content-type") ?? "").toLowerCase().startsWith("application/json"))
    return jsonError("Content-Type must be application/json.", 415, "unsupported_media_type");
  const body = await readBodyCapped(req, EXPLAIN_MAX_BODY_BYTES);
  if (!body.ok) return jsonError("Request body is too large.", 413, "payload_too_large");
  let raw: unknown;
  try {
    raw = JSON.parse(body.text);
  } catch {
    return jsonError("Invalid JSON", 400, "bad_request");
  }
  const parsed = parseExplainPayload(raw);
  if (!parsed.ok) return jsonError(parsed.error, 400, "bad_request");

  const key = process.env.GEMINI_API_KEY?.trim();
  if (!key) return jsonError("Explanations are not configured on this server.", 503, "not_configured");
  const model = process.env.GEMINI_MODEL?.trim() || "gemini-2.5-flash";
  const prompt = buildExplainPrompt(parsed.value);

  try {
    const res = await fetch(`https://generativelanguage.googleapis.com/v1beta/models/${encodeURIComponent(model)}:generateContent`, {
      method: "POST",
      headers: { "Content-Type": "application/json", "x-goog-api-key": key },
      body: JSON.stringify({ contents: [{ role: "user", parts: [{ text: prompt }] }], generationConfig: { maxOutputTokens: 400 } }),
      cache: "no-store",
      signal: AbortSignal.timeout(20_000),
    });
    if (!res.ok) {
      console.error(`[explain] upstream HTTP ${res.status}`);
      return jsonError("The explanation service is unavailable right now.", 502, "llm_error");
    }
    const out = ((await res.json()) as { candidates?: { content?: { parts?: { text?: string }[] } }[] })
      .candidates?.[0]?.content?.parts?.map((p) => p.text ?? "").join("").trim();
    if (!out) return jsonError("The explanation service returned nothing.", 502, "llm_error");
    return NextResponse.json({ text: out.slice(0, 4000), model }, { headers: { "Cache-Control": "no-store" } });
  } catch (e) {
    console.error(`[explain] upstream failure: ${(e as Error)?.name ?? "Error"}`);
    return jsonError("The explanation service is unavailable right now.", 502, "llm_error");
  }
}
