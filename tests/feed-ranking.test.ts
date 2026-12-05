import { describe, expect, it } from "vitest";
import {
  categoryQuotaShares,
  categorySlots,
  diversifyByCategory,
  exploreScore,
  feedScore,
  followMultiplier,
  hoursSince,
  interactionScore,
  interestScore,
  qualityScore,
  recencyScore,
  repeatPenalty,
} from "../shared/feed-ranking";

const now = Date.parse("2026-11-30T12:00:00.000Z");

describe("feed and explore ranking", () => {
  it("uses correct elapsed hours and exponentially decays recency", () => {
    expect(hoursSince("2026-11-30T06:00:00.000Z", now)).toBe(6);
    expect(recencyScore("2026-11-30T12:00:00.000Z", now)).toBe(1);
    expect(recencyScore("2026-11-29T12:00:00.000Z", now)).toBeCloseTo(Math.exp(-1.44));
  });

  it("combines outbound and inbound engagement with decay", () => {
    const recent = [{ kind: "like" as const, createdAt: now }];
    expect(interactionScore(recent, recent, now)).toBeCloseTo(2.3);
    expect(interactionScore(recent, [], now)).toBeGreaterThan(0);
  });

  it("applies the repeat-view cooldown and diminishing penalty", () => {
    expect(repeatPenalty(0, null, now)).toBe(1);
    expect(repeatPenalty(1, "2026-11-30T11:00:00.000Z", now)).toBe(0);
    expect(repeatPenalty(1, "2026-11-29T00:00:00.000Z", now)).toBe(0.2);
    expect(repeatPenalty(2, null, now)).toBe(0);
    expect(feedScore({ interaction: 1, createdAt: now, seenCount: 2, now })).toBe(0);
  });

  it("keeps cold-start interests positive and gives followed authors a boost", () => {
    expect(interestScore([], now)).toBe(0.1);
    expect(followMultiplier(true)).toBe(1.2);
    expect(qualityScore(0, 0)).toBeGreaterThan(0);
    expect(exploreScore({ categories: ["art"], interests: {}, quality: 1, createdAt: now, followsAuthor: true, seenCount: 0, now })).toBeGreaterThan(
      exploreScore({ categories: ["art"], interests: {}, quality: 1, createdAt: now, followsAuthor: false, seenCount: 0, now }),
    );
  });

  it("normalizes category quotas, rounds slots, and diversifies without duplicates", () => {
    const categories = ["art", "science", "travel"];
    const interests = { art: 4, science: 2, travel: 1 };
    const shares = categoryQuotaShares(categories, interests);
    expect(Object.values(shares).reduce((sum, share) => sum + share, 0)).toBeCloseTo(1);
    expect(Object.values(categorySlots(categories, interests, 24)).reduce((sum, slots) => sum + slots, 0)).toBe(24);
    const posts = [
      { id: 1, categories: ["art"], score: 10 },
      { id: 2, categories: ["science"], score: 9 },
      { id: 3, categories: ["travel"], score: 8 },
      { id: 4, categories: ["art", "science"], score: 7 },
    ];
    const selected = diversifyByCategory(posts, categories, interests, 3);
    expect(selected).toHaveLength(3);
    expect(new Set(selected.map((post) => post.id)).size).toBe(3);
  });
});
