import { describe, expect, it } from "vitest";
import {
  consumeRateLimitBucket,
  type RateLimitBucket,
} from "../server/network/rate-limit";

describe("bounded rate-limit buckets", () => {
  it("allows the configured count and rejects further requests until reset", () => {
    const buckets = new Map<string, RateLimitBucket>();

    expect(consumeRateLimitBucket(buckets, "client", 100, 1_000, 2)).toBe(true);
    expect(consumeRateLimitBucket(buckets, "client", 200, 1_000, 2)).toBe(true);
    expect(consumeRateLimitBucket(buckets, "client", 300, 1_000, 2)).toBe(false);
    expect(consumeRateLimitBucket(buckets, "client", 1_100, 1_000, 2)).toBe(true);
  });

  it("reclaims expired keys and caps storage when clients rotate addresses", () => {
    const buckets = new Map<string, RateLimitBucket>();
    for (let i = 0; i < 20_000; i += 1) {
      buckets.set(`old-${i}`, { count: 1, resetAt: 50 });
    }

    expect(consumeRateLimitBucket(buckets, "new-client", 100, 1_000, 10)).toBe(true);
    expect(buckets.size).toBe(1);
    expect(buckets.has("new-client")).toBe(true);
  });
});
