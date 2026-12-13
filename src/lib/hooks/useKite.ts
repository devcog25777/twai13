"use client";
import { useEffect, useRef, useState } from "react";
import type { BrokerQuote, Instrument } from "@/lib/brokers/types";
import { useBroker } from "@/lib/store/broker";
import { useHealth } from "@/lib/store/health";

export type KiteFetchState =
  | { kind: "idle" }
  | { kind: "loading" }
  | { kind: "ok"; quotes: Record<string, BrokerQuote>; fetchedAt: number }
  | { kind: "error"; code: string; message: string };

async function getJson<T>(url: string): Promise<T> {
  const res = await fetch(url, { cache: "no-store" });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message: string; code: string } };
  if (!res.ok) {
    const e = new Error(body.error?.message ?? `HTTP ${res.status}`) as Error & { code?: string };
    e.code = body.error?.code ?? `http_${res.status}`;
    throw e;
  }
  return body;
}

/**
 * Live India quotes from the active broker (Kite or Angel One), polled server-side via REST every `pollMs`.
 * The broker access token never reaches the browser: there is no client WebSocket to the broker.
 * Only runs when `enabled` (broker connected).
 */
export function useKiteQuotes(instruments: string[], enabled: boolean, pollMs = 2000) {
  const provider = useBroker((s) => s.status?.india.provider ?? "kite");
  const [state, setState] = useState<KiteFetchState>({ kind: "idle" });
  const [tickAt, setTickAt] = useState<number | null>(null);
  const key = instruments.join("|");
  const tokensRef = useRef<Map<number, string>>(new Map());

  useEffect(() => {
    if (!enabled || instruments.length === 0) {
      setState({ kind: "idle" });
      return;
    }
    let alive = true;
    setState((s) => (s.kind === "ok" ? s : { kind: "loading" }));
    const load = async () => {
      try {
        const q = instruments.map((i) => `i=${encodeURIComponent(i)}`).join("&");
        const body = await getJson<{ quotes: Record<string, BrokerQuote>; fetchedAt: number; rttMs: number }>(`/api/broker/${provider}/quote?${q}`);
        if (!alive) return;
        tokensRef.current = new Map(Object.values(body.quotes).map((x) => [x.token, x.instrument]));
        setState((prev) => ({
          kind: "ok",
          quotes: prev.kind === "ok" ? { ...prev.quotes, ...body.quotes } : body.quotes,
          fetchedAt: body.fetchedAt,
        }));
        const h = useHealth.getState();
        setTickAt(Date.now());
        h.upsert(provider, { status: "connected", latencyMs: body.rttMs, latencyLabel: "quote round-trip", lastMessageAt: Date.now(), lastError: null });
      } catch (e) {
        if (!alive) return;
        const err = e as Error & { code?: string };
        setState({ kind: "error", code: err.code ?? "error", message: err.message });
        useHealth.getState().upsert(provider, { status: err.code === "login_required" ? "degraded" : "error", lastError: err.message });
      }
    };
    load();
    const id = setInterval(load, pollMs);
    return () => {
      alive = false;
      clearInterval(id);
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, pollMs, provider]);

  return { state, tickAt };
}

/** Resolve MCX nearest-month futures (or equities) to tradable instruments on the active broker. */
export function useKiteInstruments(exchange: "NSE" | "BSE" | "MCX", params: { underlyings?: string[]; symbols?: string[] }, enabled: boolean) {
  const provider = useBroker((s) => s.status?.india.provider ?? "kite");
  const [state, setState] = useState<{ kind: "idle" } | { kind: "loading" } | { kind: "ok"; instruments: Instrument[] } | { kind: "error"; message: string }>({ kind: "idle" });
  const key = `${exchange}:${params.underlyings?.join(",") ?? ""}:${params.symbols?.join(",") ?? ""}`;
  useEffect(() => {
    if (!enabled) return;
    let alive = true;
    setState({ kind: "loading" });
    const q = new URLSearchParams({ exchange });
    if (params.underlyings) q.set("underlyings", params.underlyings.join(","));
    if (params.symbols) q.set("symbols", params.symbols.join(","));
    getJson<{ instruments: Instrument[] }>(`/api/broker/${provider}/instruments?${q}`)
      .then((b) => alive && setState({ kind: "ok", instruments: b.instruments }))
      .catch((e: Error) => alive && setState({ kind: "error", message: e.message }));
    return () => {
      alive = false;
    };
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [key, enabled, provider]);
  return state;
}
