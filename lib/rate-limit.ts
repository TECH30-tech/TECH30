// In-memory token bucket. Single-instance only. Swap for a shared store
// (Upstash, Redis) before horizontally scaling.

interface Bucket {
  tokens: number;
  updatedAt: number;
}

const buckets = new Map<string, Bucket>();
const MAX_BUCKETS = 25_000;

interface RateLimitOptions {
  // Refill rate per minute.
  rpm: number;
  // Burst capacity.
  burst?: number;
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  resetMs: number;
}

export function rateLimit(key: string, { rpm, burst }: RateLimitOptions): RateLimitResult {
  if (!Number.isFinite(rpm) || rpm < 1) {
    throw new RangeError('Rate limit rpm must be a finite positive number');
  }
  const capacity = burst ?? rpm;
  if (!Number.isFinite(capacity) || capacity < 1) {
    throw new RangeError('Rate limit burst must be a finite positive number');
  }
  const refillPerMs = rpm / 60_000;
  const now = Date.now();

  const existing = buckets.get(key);
  if (!existing && buckets.size >= MAX_BUCKETS) {
    const oldestKey = buckets.keys().next().value as string | undefined;
    if (oldestKey) buckets.delete(oldestKey);
  }
  const bucket: Bucket = existing ?? { tokens: capacity, updatedAt: now };
  const elapsed = now - bucket.updatedAt;
  const refilled = Math.min(capacity, bucket.tokens + elapsed * refillPerMs);

  if (refilled < 1) {
    const resetMs = Math.ceil((1 - refilled) / refillPerMs);
    buckets.set(key, { tokens: refilled, updatedAt: now });
    return { allowed: false, remaining: 0, resetMs };
  }

  const next: Bucket = { tokens: refilled - 1, updatedAt: now };
  buckets.set(key, next);
  return {
    allowed: true,
    remaining: Math.floor(next.tokens),
    resetMs: Math.ceil((capacity - next.tokens) / refillPerMs),
  };
}

// Periodic GC so the map doesn't grow unbounded for one-off IPs.
if (typeof setInterval !== 'undefined') {
  const FIVE_MIN = 5 * 60_000;
  setInterval(() => {
    const cutoff = Date.now() - FIVE_MIN;
    for (const [k, v] of buckets) {
      if (v.updatedAt < cutoff) buckets.delete(k);
    }
  }, FIVE_MIN).unref?.();
}
