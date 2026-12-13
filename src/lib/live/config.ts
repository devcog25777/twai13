/**
 * Is live trading through Angel One switched on for this server? (pure, unit-tested)
 * Fails closed: every requirement must be present, and the flag must be exactly "true".
 */
export interface LiveConfig {
  enabled: boolean;
  /** Env var names still needed, in setup order. Names only, never values. */
  missing: string[];
  /** Angel client codes allowed to trade live; empty = any client that can log in with this API key. */
  allowedClients: string[];
}

export function liveConfig(env: Record<string, string | undefined> = process.env): LiveConfig {
  const missing: string[] = [];
  if (!env.ANGEL_API_KEY?.trim()) missing.push("ANGEL_API_KEY");
  if (!env.SESSION_SECRET?.trim()) missing.push("SESSION_SECRET");
  if (!env.DATABASE_URL?.trim()) missing.push("DATABASE_URL");
  if (env.ANGEL_ENABLE_LIVE_ORDERS?.trim() !== "true") missing.push("ANGEL_ENABLE_LIVE_ORDERS=true");
  const allowedClients = (env.LIVE_ALLOWED_CLIENT_CODES ?? "")
    .split(",")
    .map((s) => s.trim().toUpperCase())
    .filter(Boolean);
  return { enabled: missing.length === 0, missing, allowedClients };
}

export function liveDisabledMessage(cfg: LiveConfig): string {
  return `Live orders are off on this server. The owner needs to add ${cfg.missing.join(", ")} to the server environment (see "Going live" in the README), run the database migration and redeploy.`;
}

export function clientAllowed(cfg: LiveConfig, clientCode: string): boolean {
  return cfg.allowedClients.length === 0 || cfg.allowedClients.includes(clientCode.trim().toUpperCase());
}

/** Start of today in IST (UTC+05:30, no DST) as a Date. */
export function istDayStart(now: number): Date {
  const IST = 330 * 60_000;
  const d = new Date(now + IST);
  return new Date(Date.UTC(d.getUTCFullYear(), d.getUTCMonth(), d.getUTCDate()) - IST);
}
