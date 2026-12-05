export type RankingEventKind =
  | "like"
  | "click"
  | "comment"
  | "share"
  | "save"
  | "read";

export type RankingEvent = {
  kind: RankingEventKind;
  createdAt: Date | string | number;
  dwellMs?: number | null;
};

export const INTERACTION_WEIGHTS: Record<RankingEventKind, number> = {
  like: 1,
  click: 1.5,
  comment: 3,
  share: 4,
  save: 4,
  read: 2,
};

export function hoursSince(
  timestamp: Date | string | number,
  now: Date | number = Date.now(),
): number {
  const thenMs =
    timestamp instanceof Date
      ? timestamp.getTime()
      : typeof timestamp === "number"
        ? timestamp
        : new Date(timestamp).getTime();
  const nowMs = now instanceof Date ? now.getTime() : now;
  if (!Number.isFinite(thenMs) || !Number.isFinite(nowMs)) return 0;
  return Math.max(0, (nowMs - thenMs) / 3_600_000);
}

function decayedWeight(event: RankingEvent, now: Date | number, rate: number): number {
  const weight = INTERACTION_WEIGHTS[event.kind];
  return weight * Math.exp(-rate * hoursSince(event.createdAt, now));
}

export function interactionScore(
  outbound: RankingEvent[],
  inbound: RankingEvent[],
  now: Date | number = Date.now(),
): number {
  const out = outbound.reduce((sum, event) => sum + decayedWeight(event, now, 0.02), 0);
  const incoming = inbound.reduce((sum, event) => sum + decayedWeight(event, now, 0.02), 0);
  return out + 0.8 * incoming + 0.5 * Math.min(out, incoming);
}

export function recencyScore(
  createdAt: Date | string | number,
  now: Date | number = Date.now(),
): number {
  return Math.exp(-0.06 * hoursSince(createdAt, now));
}

export function repeatPenalty(
  seenCount: number,
  lastSeenAt: Date | string | number | null | undefined,
  now: Date | number = Date.now(),
): number {
  if (seenCount >= 2) return 0;
  if (lastSeenAt != null && hoursSince(lastSeenAt, now) < 12) return 0;
  return 1 / (1 + 4 * Math.max(0, seenCount));
}

export function feedScore(input: {
  interaction: number;
  createdAt: Date | string | number;
  seenCount: number;
  lastSeenAt?: Date | string | number | null;
  now?: Date | number;
}): number {
  const now = input.now ?? Date.now();
  const repeat = repeatPenalty(input.seenCount, input.lastSeenAt, now);
  if (repeat === 0) return 0;
  return (
    (1 + 1.5 * Math.log1p(Math.max(0, input.interaction))) *
    recencyScore(input.createdAt, now) *
    repeat
  );
}

export function interestScore(
  events: RankingEvent[],
  now: Date | number = Date.now(),
): number {
  return (
    0.1 +
    events.reduce((sum, event) => sum + decayedWeight(event, now, 0.015), 0)
  );
}

export function followMultiplier(followsAuthor: boolean): number {
  return followsAuthor ? 1.2 : 1;
}

export function qualityScore(engagementScore: number, viewCount: number): number {
  const engagement = Math.max(0, engagementScore);
  const views = Math.max(0, viewCount);
  return Math.max(0.1, 1 + Math.log1p(engagement) / Math.log1p(views + 1));
}

export function exploreScore(input: {
  categories: string[];
  interests: Record<string, number>;
  quality: number;
  createdAt: Date | string | number;
  followsAuthor: boolean;
  seenCount: number;
  lastSeenAt?: Date | string | number | null;
  now?: Date | number;
}): number {
  const now = input.now ?? Date.now();
  const repeat = repeatPenalty(input.seenCount, input.lastSeenAt, now);
  if (repeat === 0) return 0;
  const categoryInterest = input.categories.reduce(
    (sum, category) => sum + Math.max(0.1, input.interests[category] ?? 0.1),
    0,
  );
  return (
    categoryInterest *
    Math.max(0.1, input.quality) *
    Math.exp(-0.025 * hoursSince(input.createdAt, now)) *
    followMultiplier(input.followsAuthor) *
    repeat
  );
}

export function categoryQuotaShares(
  categories: string[],
  interests: Record<string, number>,
): Record<string, number> {
  const unique = [...new Set(categories)];
  if (unique.length === 0) return {};
  const weights = unique.map((category) =>
    Math.pow(Math.max(0.1, interests[category] ?? 0.1), 0.6),
  );
  const total = weights.reduce((sum, value) => sum + value, 0);
  return Object.fromEntries(
    unique.map((category, index) => [
      category,
      0.9 * (weights[index]! / total) + 0.1 / unique.length,
    ]),
  );
}

export function categorySlots(
  categories: string[],
  interests: Record<string, number>,
  totalSlots: number,
): Record<string, number> {
  const shares = categoryQuotaShares(categories, interests);
  const unique = Object.keys(shares);
  const slots = Object.fromEntries(
    unique.map((category) => [category, Math.round(shares[category]! * totalSlots)]),
  );
  let difference = totalSlots - Object.values(slots).reduce((sum, value) => sum + value, 0);
  const byPriority = [...unique].sort((left, right) => {
    const shareDifference = shares[right]! - shares[left]!;
    return difference > 0 ? shareDifference : -shareDifference;
  });
  let cursor = 0;
  while (difference !== 0 && byPriority.length > 0) {
    const category = byPriority[cursor % byPriority.length]!;
    if (difference > 0) {
      slots[category] += 1;
      difference -= 1;
    } else if (slots[category] > 0) {
      slots[category] -= 1;
      difference += 1;
    }
    cursor += 1;
  }
  return slots;
}

export function diversifyByCategory<T extends {
  id: number;
  categories: string[];
  score: number;
}>(
  posts: T[],
  categories: string[],
  interests: Record<string, number>,
  limit: number,
): T[] {
  if (limit <= 0) return [];
  const uniqueCategories = [...new Set(categories)];
  const slots = categorySlots(uniqueCategories, interests, limit);
  const ordered = [...posts].sort((a, b) => b.score - a.score || b.id - a.id);
  const selected = new Map<number, T>();
  for (const category of uniqueCategories) {
    const categoryPosts = ordered.filter((post) => post.categories.includes(category));
    let added = 0;
    for (const post of categoryPosts) {
      if (selected.has(post.id)) continue;
      selected.set(post.id, post);
      added += 1;
      if (added >= slots[category]!) break;
    }
  }
  for (const post of ordered) {
    if (selected.size >= limit) break;
    if (!selected.has(post.id)) selected.set(post.id, post);
  }
  return [...selected.values()]
    .sort((a, b) => b.score - a.score || b.id - a.id)
    .slice(0, limit);
}
