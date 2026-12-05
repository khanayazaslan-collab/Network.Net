export type RateLimitBucket = { count: number; resetAt: number };

const MAX_RATE_LIMIT_BUCKETS = 20_000;

/** Increment a fixed-window bucket while keeping attacker-controlled keys bounded. */
export function consumeRateLimitBucket(
  buckets: Map<string, RateLimitBucket>,
  key: string,
  now: number,
  windowMs: number,
  limit: number,
): boolean {
  const bucket = buckets.get(key);
  if (bucket && bucket.resetAt > now) {
    bucket.count += 1;
    return bucket.count <= limit;
  }

  if (!bucket && buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
    for (const [candidate, value] of buckets) {
      if (value.resetAt <= now) buckets.delete(candidate);
    }
    while (buckets.size >= MAX_RATE_LIMIT_BUCKETS) {
      const oldest = buckets.keys().next();
      if (oldest.done) break;
      buckets.delete(oldest.value);
    }
  }

  buckets.set(key, { count: 1, resetAt: now + windowMs });
  return true;
}
