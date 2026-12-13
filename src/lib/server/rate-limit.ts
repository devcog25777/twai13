import "server-only";

/**
 * In-memory token bucket keyed by client (IP). Per server instance: on serverless each warm
 * instance keeps its own buckets, so the effective global limit is per-instance. Good enough
 * to stop casual abuse of a paid upstream; use a shared store (Redis/Upstash) for a hard cap.
 */
export interface TakeResult {
  ok: boolean;
  remaining: number;
  /** Whole seconds until one token is available again (0 when ok). */
  retryAfterSec: number;
}

export class TokenBucket {
  private buckets = new Map<string, { tokens: number; ts: number }>();

  constructor(
    readonly capacity: number,
    readonly refillPerSec: number,
    private readonly maxKeys = 10_000,
  ) {}

  take(key: string, now = Date.now()): TakeResult {
    const b = this.buckets.get(key) ?? { tokens: this.capacity, ts: now };
    const tokens = Math.min(this.capacity, b.tokens + ((now - b.ts) / 1000) * this.refillPerSec);
    if (tokens < 1) {
      this.buckets.set(key, { tokens, ts: now });
      return { ok: false, remaining: 0, retryAfterSec: Math.max(1, Math.ceil((1 - tokens) / this.refillPerSec)) };
    }
    this.buckets.delete(key); // re-insert to keep Map order ≈ LRU
    this.buckets.set(key, { tokens: tokens - 1, ts: now });
    if (this.buckets.size > this.maxKeys) {
      const oldest = this.buckets.keys().next().value;
      if (oldest !== undefined) this.buckets.delete(oldest);
    }
    return { ok: true, remaining: Math.floor(tokens - 1), retryAfterSec: 0 };
  }

  reset() {
    this.buckets.clear();
  }
}
