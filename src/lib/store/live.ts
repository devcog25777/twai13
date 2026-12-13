"use client";
import { create } from "zustand";
import type { RiskLimits, RiskResult } from "@/lib/live/risk";
import type { KillSwitchState } from "@/lib/live/store";

export interface LiveState {
  enabled: boolean;
  /** Server flag on and the kill switch / audit database reachable. */
  available?: boolean;
  missing: string[];
  message: string | null;
  angel: { configured: boolean; connected: boolean; clientCode: string | null; userName: string | null; allowed: boolean | null };
  killSwitch: KillSwitchState | null;
  dbError: string | null;
  limits: RiskLimits;
}

interface Store {
  state: LiveState | null;
  error: string | null;
  refresh: () => Promise<void>;
}

export const useLive = create<Store>((set) => ({
  state: null,
  error: null,
  refresh: async () => {
    try {
      const res = await fetch("/api/live/state", { cache: "no-store" });
      if (!res.ok) throw new Error(`HTTP ${res.status}`);
      set({ state: (await res.json()) as LiveState, error: null });
    } catch (e) {
      set({ error: (e as Error).message });
    }
  },
}));

export class LiveApiError extends Error {
  constructor(message: string, readonly code: string, readonly status: number, readonly risk: RiskResult | null = null) {
    super(message);
  }
}

/** JSON call to a live route; throws LiveApiError with the server's code and message. */
export async function liveFetch<T>(url: string, init?: { method?: "GET" | "POST" | "DELETE"; body?: unknown }): Promise<T> {
  const res = await fetch(url, {
    method: init?.method ?? "GET",
    cache: "no-store",
    headers: init?.body === undefined ? undefined : { "Content-Type": "application/json" },
    body: init?.body === undefined ? undefined : JSON.stringify(init.body),
  });
  const body = (await res.json().catch(() => ({}))) as T & { error?: { message: string; code: string }; risk?: RiskResult | null };
  if (!res.ok) throw new LiveApiError(body.error?.message ?? `HTTP ${res.status}`, body.error?.code ?? `http_${res.status}`, res.status, body.risk ?? null);
  return body;
}

/**
 * True only when the server says live trading is switched on and its safeguards answer
 * (order confirmation and risk limits are code; kill switch and audit log need the DB).
 * Anything else, including "still checking", reads as not available yet.
 */
export function liveAvailable(s: LiveState | null): boolean {
  return Boolean(s && s.enabled && (s.available ?? (s.killSwitch !== null && !s.dbError)));
}

export const LIVE_NOT_AVAILABLE = "Not available yet";

/** Which next step stands between the user and a live order, if any. */
export type LiveBlocker =
  | { kind: "checking" }
  | { kind: "server"; missing: string[] }
  | { kind: "db"; message: string }
  | { kind: "login" }
  | { kind: "not_allowed"; clientCode: string }
  | { kind: "kill_switch"; reason: string | null }
  | null;

export function liveBlocker(s: LiveState | null): LiveBlocker {
  if (!s) return { kind: "checking" };
  if (!s.enabled) return { kind: "server", missing: s.missing };
  if (s.dbError) return { kind: "db", message: s.dbError };
  if (!s.angel.connected) return { kind: "login" };
  if (s.angel.allowed === false) return { kind: "not_allowed", clientCode: s.angel.clientCode ?? "" };
  if (s.killSwitch?.engaged) return { kind: "kill_switch", reason: s.killSwitch.reason };
  return null;
}
