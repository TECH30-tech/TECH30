// In-memory token bucket. Single-instance only. Swap for a shared store
// (Upstash, Redis) before horizontally scaling.

interface Bucket {
  tokens: number;
  updatedAt: number;
  // When the bucket is full again, so forgetting it changes nothing.
  fullAt: number;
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
  const bucket = existing ?? { tokens: capacity, updatedAt: now };
  const fullAt = (tokens: number) => now + (capacity - tokens) / refillPerMs;
  const elapsed = now - bucket.updatedAt;
  const refilled = Math.min(capacity, bucket.tokens + elapsed * refillPerMs);

  if (refilled < 1) {
    const resetMs = Math.ceil((1 - refilled) / refillPerMs);
    buckets.set(key, { tokens: refilled, updatedAt: now, fullAt: fullAt(refilled) });
    return { allowed: false, remaining: 0, resetMs };
  }

  const next: Bucket = { tokens: refilled - 1, updatedAt: now, fullAt: fullAt(refilled - 1) };
  buckets.set(key, next);
  return {
    allowed: true,
    remaining: Math.floor(next.tokens),
    resetMs: Math.ceil((capacity - next.tokens) / refillPerMs),
  };
}

/** Drops buckets that have refilled. A slow limit is not reset by going quiet. */
export function sweepBuckets(now = Date.now()) {
  for (const [k, v] of buckets) {
    if (v.fullAt <= now) buckets.delete(k);
  }
}

// Periodic GC so the map doesn't grow unbounded for one-off IPs.
if (typeof setInterval !== 'undefined') {
  setInterval(() => sweepBuckets(), 5 * 60_000).unref?.();
}
