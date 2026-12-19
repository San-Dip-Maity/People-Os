/**
 * Lightweight in-memory sliding-window rate limiter for single-instance / dev use.
 *
 * PRODUCTION NOTE: For multi-instance horizontal scaling (e.g. serverless or
 * multi-pod Kubernetes), replace the Map backing store with a shared Redis /
 * Upstash sliding-window implementation so limits apply globally across nodes.
 */

interface BucketEntry {
  timestamps: number[];
}

const buckets = new Map<string, BucketEntry>();

// Periodic pruning threshold to bound memory usage
const MAX_BUCKETS = 10_000;

function pruneExpired(now: number, maxWindowMs: number) {
  if (buckets.size < MAX_BUCKETS) return;
  for (const [key, entry] of buckets) {
    entry.timestamps = entry.timestamps.filter((ts) => now - ts < maxWindowMs);
    if (entry.timestamps.length === 0) {
      buckets.delete(key);
    }
  }
}

export interface RateLimitResult {
  allowed: boolean;
  remaining: number;
  retryAfterSeconds: number;
}

export function checkRateLimit(
  key: string,
  limit: number,
  windowMs: number
): RateLimitResult {
  const now = Date.now();
  pruneExpired(now, windowMs);

  const entry = buckets.get(key) ?? { timestamps: [] };
  entry.timestamps = entry.timestamps.filter((ts) => now - ts < windowMs);

  if (entry.timestamps.length >= limit) {
    const oldest = entry.timestamps[0] ?? now;
    const retryAfterMs = Math.max(0, windowMs - (now - oldest));
    buckets.set(key, entry);
    return {
      allowed: false,
      remaining: 0,
      retryAfterSeconds: Math.max(1, Math.ceil(retryAfterMs / 1000)),
    };
  }

  entry.timestamps.push(now);
  buckets.set(key, entry);
  return {
    allowed: true,
    remaining: Math.max(0, limit - entry.timestamps.length),
    retryAfterSeconds: 0,
  };
}

/** Test-only helper to clear rate-limit state between isolated tests. */
export function resetRateLimitsForTest() {
  buckets.clear();
}
