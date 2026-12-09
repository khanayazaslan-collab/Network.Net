import type { Request, Response, RequestHandler, Router } from "express";
import { and, desc, eq, gt, inArray, isNull, lt, lte, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  networkAccounts,
  networkBlocks,
  networkCategories,
  networkClubMembers,
  networkClubEvents,
  networkClubEventRsvps,
  networkMedia,
  networkNotifications,
  networkClubPromptResponses,
  networkClubPrompts,
  networkConversations,
  networkFeedCategoryPreferences,
  networkFeedPreferences,
  networkPosts,
  networkPostCategories,
  networkSharedBoardItems,
  networkSharedBoards,
  networkSharedFeedCategories,
  networkSharedFeedActivities,
  networkSharedFeedActivityResponses,
  networkSharedFeedMembers,
  networkSharedFeeds,
  networkSessions,
  type NetworkAccount,
} from "../../drizzle/schema";
import type { NetworkPost } from "../../shared/network";
import type { NetworkDb } from "./db";
import { isActiveAccount } from "./permissions";
import { MAX_EVENT_SCHEDULE_MS } from "../../lib/event-date-time";

type Auth = { account: NetworkAccount; session: typeof networkSessions.$inferSelect; rawToken: string };
type CommunityRouteDeps = {
  authenticate: (req: Request) => Promise<Auth>;
  requireDb: () => NetworkDb;
  fail: (status: number, code: string) => never;
  visiblePost: (db: NetworkDb, post: typeof networkPosts.$inferSelect, viewerId: number) => Promise<boolean>;
  toNetworkPost: (db: NetworkDb, post: typeof networkPosts.$inferSelect, viewerId: number) => Promise<NetworkPost | null>;
  assertConversationAccess: (db: NetworkDb, conversation: typeof networkConversations.$inferSelect, auth: Auth) => Promise<unknown>;
};

function asyncRoute(handler: (req: Request, res: Response) => Promise<void>): RequestHandler {
  return (req, res, next) => { void handler(req, res).catch(next); };
}

function pathId(value: unknown, fail: CommunityRouteDeps["fail"]): number {
  const result = z.coerce.number().int().positive().safeParse(value);
  if (!result.success) return fail(400, "invalid_id");
  return result.data;
}

function parseInput<T extends z.ZodTypeAny>(schema: T, value: unknown, fail: CommunityRouteDeps["fail"]): z.infer<T> {
  const result = schema.safeParse(value);
  if (!result.success) return fail(400, result.error.issues[0]?.message ?? "invalid_input");
  return result.data;
}

/**
 * Kulüp üyeliği. Sahip (Docka) ve site yöneticisi her kulüpte sahip sayılır.
 * Platform "moderator" rolü kulüp yetkisi VERMEZ; kulüp rolü yalnızca üyelik
 * tablosundan gelir (önceden platform moderatörü tüm kulüplerin etkinlik ve
 * anketlerini yönetebiliyordu).
 */
async function assertClubMember(
  db: NetworkDb,
  clubId: number,
  auth: { account: Pick<NetworkAccount, "id" | "role" | "username"> },
  fail: CommunityRouteDeps["fail"],
) {
  if (auth.account.role === "owner" || auth.account.role === "admin")
    return { role: "owner" as const };
  const [membership] = await db.select({ role: networkClubMembers.role })
    .from(networkClubMembers)
    .where(and(eq(networkClubMembers.clubId, clubId), eq(networkClubMembers.accountId, auth.account.id)))
    .limit(1);
  if (!membership) fail(403, "club_membership_required");
  return membership;
}

async function assertUnblocked(db: NetworkDb, a: number, b: number, fail: CommunityRouteDeps["fail"]) {
  const [row] = await db.select({ id: networkBlocks.id }).from(networkBlocks)
    .where(or(and(eq(networkBlocks.blockerId, a), eq(networkBlocks.blockedId, b)), and(eq(networkBlocks.blockerId, b), eq(networkBlocks.blockedId, a))))
    .limit(1);
  if (row) fail(403, "blocked");
}

export function registerCommunityRoutes(router: Router, deps: CommunityRouteDeps): void {
  const { authenticate, requireDb, fail, assertConversationAccess } = deps;

  async function activeSharedFeed(db: NetworkDb, feedId: number, accountId: number) {
    const [feed] = await db.select().from(networkSharedFeeds).where(eq(networkSharedFeeds.id, feedId)).limit(1);
    if (!feed) fail(404, "shared_feed_not_found");
    const [membership] = await db.select({ status: networkSharedFeedMembers.status })
      .from(networkSharedFeedMembers)
      .where(and(eq(networkSharedFeedMembers.feedId, feedId), eq(networkSharedFeedMembers.accountId, accountId)))
      .limit(1);
    if (!membership || membership.status !== "active") fail(403, "shared_feed_membership_required");
    return feed;
  }

  async function authorizeBoard(db: NetworkDb, scopeType: "club" | "conversation", scopeId: number, auth: Auth) {
    if (scopeType === "club") {
      await assertClubMember(db, scopeId, auth, fail);
      return;
    }
    const [conversation] = await db.select().from(networkConversations)
      .where(eq(networkConversations.id, scopeId)).limit(1);
    if (!conversation) fail(404, "conversation_not_found");
    await assertConversationAccess(db, conversation, auth);
  }

  router.get("/clubs/:id/events", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const clubId = pathId(req.params.id, fail);
    await assertClubMember(db, clubId, auth, fail);
    const rows = await db.select().from(networkClubEvents).where(eq(networkClubEvents.clubId, clubId)).orderBy(networkClubEvents.startsAt).limit(100);
    const eventIds = rows.map((event) => event.id);
    const [counts, ownRows] = eventIds.length ? await Promise.all([
      db.select({ eventId: networkClubEventRsvps.eventId, status: networkClubEventRsvps.status, count: sql<number>`count(*)` }).from(networkClubEventRsvps).where(inArray(networkClubEventRsvps.eventId, eventIds)).groupBy(networkClubEventRsvps.eventId, networkClubEventRsvps.status),
      db.select({ eventId: networkClubEventRsvps.eventId, status: networkClubEventRsvps.status }).from(networkClubEventRsvps).where(and(eq(networkClubEventRsvps.accountId, auth.account.id), inArray(networkClubEventRsvps.eventId, eventIds))),
    ]) : [[], []];
    const ownByEvent = new Map(ownRows.map((row) => [row.eventId, row.status]));
    const countByEvent = new Map<number, { going: number; interested: number }>();
    for (const row of counts) {
      const value = countByEvent.get(row.eventId) ?? { going: 0, interested: 0 };
      value[row.status] = Number(row.count);
      countByEvent.set(row.eventId, value);
    }
    const events = rows.map((event) => ({ ...event, startsAt: event.startsAt.toISOString(), endsAt: event.endsAt?.toISOString() ?? null, goingCount: countByEvent.get(event.id)?.going ?? 0, interestedCount: countByEvent.get(event.id)?.interested ?? 0, ownRsvp: ownByEvent.get(event.id) ?? null }));
    res.json({ events });
  }));

  router.post("/clubs/:id/events", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const clubId = pathId(req.params.id, fail);
    // Güvenlik: sahip/yönetici kontrolü `assertClubMember` içinde; platform
    // "moderator" rolü kulüp yetkisi vermez.
    const membership = await assertClubMember(db, clubId, auth, fail);
    if (membership.role !== "owner" && membership.role !== "moderator") fail(403, "club_moderator_required");
    const input = parseInput(z.object({ title: z.string().trim().min(3).max(100), description: z.string().trim().max(1000).default(""), location: z.string().trim().max(180).default(""), mediaId: z.number().int().positive().nullable().optional(), startsAt: z.string().datetime(), endsAt: z.string().datetime().nullable().optional() }).strict().superRefine((value, ctx) => {
      const starts = Date.parse(value.startsAt);
      const ends = value.endsAt ? Date.parse(value.endsAt) : null;
      if (!Number.isFinite(starts) || starts < Date.now() - 60_000 || starts > Date.now() + MAX_EVENT_SCHEDULE_MS) ctx.addIssue({ code: "custom", message: "invalid_event_time" });
      if (ends !== null && (!Number.isFinite(ends) || ends <= starts)) ctx.addIssue({ code: "custom", message: "invalid_event_end" });
    }), req.body, fail);
    if (input.mediaId) {
      const [media] = await db.select({ id: networkMedia.id }).from(networkMedia).where(and(eq(networkMedia.id, input.mediaId), eq(networkMedia.ownerId, auth.account.id), eq(networkMedia.purpose, "post"), isNull(networkMedia.deletedAt))).limit(1);
      if (!media) fail(400, "invalid_event_image");
    }
    const members = await db.select({ accountId: networkClubMembers.accountId }).from(networkClubMembers).where(eq(networkClubMembers.clubId, clubId)).limit(5000);
    const notifications = members.filter((member) => member.accountId !== auth.account.id).map((member) => ({ accountId: member.accountId, actorId: auth.account.id, kind: "event" as const, entityId: clubId }));
    let eventId = 0;
    await db.transaction(async (tx) => {
      const inserted = await tx.insert(networkClubEvents).values({ clubId, creatorId: auth.account.id, title: input.title, description: input.description, location: input.location, mediaId: input.mediaId ?? null, startsAt: new Date(input.startsAt), endsAt: input.endsAt ? new Date(input.endsAt) : null });
      eventId = Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0);
      if (!eventId) fail(500, "club_event_create_failed");
      for (let offset = 0; offset < notifications.length; offset += 500) await tx.insert(networkNotifications).values(notifications.slice(offset, offset + 500));
    });
    res.status(201).json({ eventId });
  }));

  router.put("/club-events/:id/rsvp", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const eventId = pathId(req.params.id, fail);
    const [event] = await db.select().from(networkClubEvents).where(eq(networkClubEvents.id, eventId)).limit(1);
    if (!event) fail(404, "club_event_not_found");
    await assertClubMember(db, event.clubId, auth, fail);
    const input = parseInput(z.object({ status: z.enum(["going", "interested", "none"]) }).strict(), req.body, fail);
    if (input.status === "none") await db.delete(networkClubEventRsvps).where(and(eq(networkClubEventRsvps.eventId, eventId), eq(networkClubEventRsvps.accountId, auth.account.id)));
    else await db.insert(networkClubEventRsvps).values({ eventId, accountId: auth.account.id, status: input.status }).onDuplicateKeyUpdate({ set: { status: input.status, updatedAt: new Date() } });
    res.json({ status: input.status === "none" ? null : input.status });
  }));

  router.delete("/club-events/:id", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const eventId = pathId(req.params.id, fail);
    const [event] = await db.select().from(networkClubEvents).where(eq(networkClubEvents.id, eventId)).limit(1);
    if (!event) fail(404, "club_event_not_found");
    const [membership] = await db.select({ role: networkClubMembers.role }).from(networkClubMembers).where(and(eq(networkClubMembers.clubId, event.clubId), eq(networkClubMembers.accountId, auth.account.id))).limit(1);
    const canManage = membership?.role === "owner" || membership?.role === "moderator";
    if (!canManage && event.creatorId !== auth.account.id) fail(403, "club_moderator_required");
    await db.delete(networkClubEvents).where(eq(networkClubEvents.id, eventId));
    res.json({ removed: true });
  }));

  router.get("/shared-feeds", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const rows = await db.select({
      feedId: networkSharedFeeds.id,
      name: networkSharedFeeds.name,
      description: networkSharedFeeds.description,
      ownerId: networkSharedFeeds.ownerId,
      status: networkSharedFeedMembers.status,
      createdAt: networkSharedFeeds.createdAt,
    }).from(networkSharedFeedMembers)
      .innerJoin(networkSharedFeeds, eq(networkSharedFeedMembers.feedId, networkSharedFeeds.id))
      .where(eq(networkSharedFeedMembers.accountId, auth.account.id))
      .orderBy(desc(networkSharedFeeds.createdAt)).limit(100);
    res.json({ feeds: rows.map((row) => ({ ...row, id: row.feedId, createdAt: row.createdAt.toISOString() })) });
  }));

  router.post("/shared-feeds", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const input = parseInput(z.object({
      name: z.string().trim().min(2).max(60),
      description: z.string().trim().max(240).default(""),
      categorySlugs: z.array(z.string().min(1).max(64)).min(1).max(9),
      inviteAccountIds: z.array(z.coerce.number().int().positive()).max(8).default([]),
    }).strict(), req.body, fail);
    const inviteIds = [...new Set(input.inviteAccountIds)].filter((id) => id !== auth.account.id);
    const categories = await db.select({ id: networkCategories.id, slug: networkCategories.slug })
      .from(networkCategories).where(inArray(networkCategories.slug, input.categorySlugs));
    if (categories.length !== new Set(input.categorySlugs).size) fail(400, "invalid_category");
    if (inviteIds.length) {
      const accounts = await db.select().from(networkAccounts).where(inArray(networkAccounts.id, inviteIds));
      if (accounts.length !== inviteIds.length || accounts.some((account) => !isActiveAccount(account))) fail(400, "invalid_invitee");
      for (const inviteeId of inviteIds) await assertUnblocked(db, auth.account.id, inviteeId, fail);
    }
    const feedId = await db.transaction(async (tx) => {
      const inserted = await tx.insert(networkSharedFeeds).values({ ownerId: auth.account.id, name: input.name, description: input.description });
      const id = Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0);
      if (!id) fail(500, "shared_feed_create_failed");
      await tx.insert(networkSharedFeedMembers).values([
        { feedId: id, accountId: auth.account.id, status: "active" as const },
        ...inviteIds.map((accountId) => ({ feedId: id, accountId, status: "invited" as const })),
      ]);
      await tx.insert(networkSharedFeedCategories).values(categories.map((category) => ({ feedId: id, categoryId: category.id })));
      return id;
    });
    res.status(201).json({ feedId });
  }));

  router.delete("/shared-feeds/:id", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const feedId = pathId(req.params.id, fail);
    const [feed] = await db.select({ ownerId: networkSharedFeeds.ownerId })
      .from(networkSharedFeeds).where(eq(networkSharedFeeds.id, feedId)).limit(1);
    if (!feed) fail(404, "shared_feed_not_found");
    if (feed.ownerId !== auth.account.id) fail(403, "shared_feed_owner_required");
    await db.delete(networkSharedFeeds).where(eq(networkSharedFeeds.id, feedId));
    res.json({ deleted: true });
  }));

  router.get("/shared-feeds/invitations", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const rows = await requireDb().select({
      id: networkSharedFeeds.id,
      name: networkSharedFeeds.name,
      description: networkSharedFeeds.description,
      ownerId: networkSharedFeeds.ownerId,
    }).from(networkSharedFeedMembers)
      .innerJoin(networkSharedFeeds, eq(networkSharedFeedMembers.feedId, networkSharedFeeds.id))
      .where(and(eq(networkSharedFeedMembers.accountId, auth.account.id), eq(networkSharedFeedMembers.status, "invited")))
      .orderBy(desc(networkSharedFeeds.createdAt)).limit(50);
    res.json({ invitations: rows });
  }));

  router.post("/shared-feeds/:id/accept", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const feedId = pathId(req.params.id, fail);
    const [feed] = await requireDb().select().from(networkSharedFeeds).where(eq(networkSharedFeeds.id, feedId)).limit(1);
    if (!feed) fail(404, "shared_feed_not_found");
    await assertUnblocked(requireDb(), auth.account.id, feed.ownerId, fail);
    const result = await requireDb().update(networkSharedFeedMembers).set({ status: "active" })
      .where(and(eq(networkSharedFeedMembers.feedId, feedId), eq(networkSharedFeedMembers.accountId, auth.account.id), eq(networkSharedFeedMembers.status, "invited")));
    if (Number((result as Array<{ affectedRows?: number }>)[0]?.affectedRows ?? 0) < 1) {
      const [active] = await requireDb().select({ id: networkSharedFeedMembers.id }).from(networkSharedFeedMembers)
        .where(and(eq(networkSharedFeedMembers.feedId, feedId), eq(networkSharedFeedMembers.accountId, auth.account.id), eq(networkSharedFeedMembers.status, "active"))).limit(1);
      if (!active) fail(404, "shared_feed_invitation_not_found");
    }
    res.json({ joined: true });
  }));

  router.get("/shared-feeds/:id/activities", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const feedId = pathId(req.params.id, fail);
    await activeSharedFeed(db, feedId, auth.account.id);
    const rows = await db.select().from(networkSharedFeedActivities).where(eq(networkSharedFeedActivities.feedId, feedId)).orderBy(desc(networkSharedFeedActivities.createdAt)).limit(100);
    const ids = rows.map((row) => row.id);
    const [counts, ownRows] = ids.length ? await Promise.all([
      db.select({ activityId: networkSharedFeedActivityResponses.activityId, response: networkSharedFeedActivityResponses.response, count: sql<number>`count(*)` }).from(networkSharedFeedActivityResponses).where(inArray(networkSharedFeedActivityResponses.activityId, ids)).groupBy(networkSharedFeedActivityResponses.activityId, networkSharedFeedActivityResponses.response),
      db.select({ activityId: networkSharedFeedActivityResponses.activityId, response: networkSharedFeedActivityResponses.response }).from(networkSharedFeedActivityResponses).where(and(eq(networkSharedFeedActivityResponses.accountId, auth.account.id), inArray(networkSharedFeedActivityResponses.activityId, ids))),
    ]) : [[], []];
    const ownMap = new Map(ownRows.map((row) => [row.activityId, row.response]));
    const countMap = new Map<number, Record<string, number>>();
    for (const row of counts) { const map = countMap.get(row.activityId) ?? {}; map[row.response] = Number(row.count); countMap.set(row.activityId, map); }
    res.json({ activities: rows.map((row) => ({ ...row, options: row.options ? JSON.parse(row.options) as string[] : [], startsAt: row.startsAt?.toISOString() ?? null, endsAt: row.endsAt?.toISOString() ?? null, createdAt: row.createdAt.toISOString(), counts: countMap.get(row.id) ?? {}, ownResponse: ownMap.get(row.id) ?? null })) });
  }));

  router.post("/shared-feeds/:id/activities", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const feedId = pathId(req.params.id, fail);
    await activeSharedFeed(db, feedId, auth.account.id);
    const input = parseInput(z.discriminatedUnion("kind", [
      z.object({ kind: z.literal("poll"), title: z.string().trim().min(3).max(120), details: z.string().trim().max(1000).default(""), options: z.array(z.string().trim().min(1).max(80)).min(2).max(8) }).strict(),
      z.object({ kind: z.literal("event"), title: z.string().trim().min(3).max(120), details: z.string().trim().max(1000).default(""), startsAt: z.string().datetime(), endsAt: z.string().datetime().nullable().optional() }).strict().superRefine((value, ctx) => { const start = Date.parse(value.startsAt); const end = value.endsAt ? Date.parse(value.endsAt) : null; if (start < Date.now() - 60_000 || start > Date.now() + MAX_EVENT_SCHEDULE_MS) ctx.addIssue({ code: "custom", message: "invalid_event_time" }); if (end !== null && end <= start) ctx.addIssue({ code: "custom", message: "invalid_event_end" }); }),
    ]), req.body, fail);
    const values = input.kind === "poll"
      ? { feedId, creatorId: auth.account.id, kind: "poll" as const, title: input.title, details: input.details, options: JSON.stringify([...new Set(input.options)]) }
      : { feedId, creatorId: auth.account.id, kind: "event" as const, title: input.title, details: input.details, options: null, startsAt: new Date(input.startsAt), endsAt: input.endsAt ? new Date(input.endsAt) : null };
    if (input.kind === "poll" && new Set(input.options).size !== input.options.length) fail(400, "duplicate_poll_option");
    const inserted = await db.insert(networkSharedFeedActivities).values(values);
    res.status(201).json({ activityId: Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0) });
  }));

  router.put("/shared-feed-activities/:id/response", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const activityId = pathId(req.params.id, fail);
    const [activity] = await db.select().from(networkSharedFeedActivities).where(eq(networkSharedFeedActivities.id, activityId)).limit(1);
    if (!activity) fail(404, "shared_activity_not_found");
    await activeSharedFeed(db, activity.feedId, auth.account.id);
    const input = parseInput(z.object({ response: z.string().trim().min(1).max(120) }).strict(), req.body, fail);
    if (activity.kind === "poll") {
      const options = activity.options ? JSON.parse(activity.options) as string[] : [];
      if (!options.includes(input.response)) fail(400, "invalid_poll_option");
    } else if (input.response !== "going" && input.response !== "interested" && input.response !== "none") fail(400, "invalid_event_response");
    if (input.response === "none") await db.delete(networkSharedFeedActivityResponses).where(and(eq(networkSharedFeedActivityResponses.activityId, activityId), eq(networkSharedFeedActivityResponses.accountId, auth.account.id)));
    else await db.insert(networkSharedFeedActivityResponses).values({ activityId, accountId: auth.account.id, response: input.response }).onDuplicateKeyUpdate({ set: { response: input.response, createdAt: new Date() } });
    res.json({ saved: true });
  }));

  router.get("/shared-feeds/:id/posts", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const feedId = pathId(req.params.id, fail);
    await activeSharedFeed(db, feedId, auth.account.id);
    const before = req.query.before === undefined ? undefined : pathId(req.query.before, fail);
    const [members, categories] = await Promise.all([
      db.select({ accountId: networkSharedFeedMembers.accountId }).from(networkSharedFeedMembers)
        .where(and(eq(networkSharedFeedMembers.feedId, feedId), eq(networkSharedFeedMembers.status, "active"))),
      db.select({ categoryId: networkSharedFeedCategories.categoryId }).from(networkSharedFeedCategories)
        .where(eq(networkSharedFeedCategories.feedId, feedId)),
    ]);
    const authorIds = members.map((row) => row.accountId);
    const categoryIds = categories.map((row) => row.categoryId);
    const conditions = [eq(networkPosts.visibility, "public" as const), isNull(networkPosts.deletedAt)];
    if (before) conditions.push(lt(networkPosts.id, before));
    const categoryPostIds = categoryIds.length
      ? db.select({ postId: networkPostCategories.postId })
          .from(networkPostCategories)
          .where(inArray(networkPostCategories.categoryId, categoryIds))
      : undefined;
    const filter = categoryPostIds
      ? or(inArray(networkPosts.authorId, authorIds), inArray(networkPosts.id, categoryPostIds))
      : inArray(networkPosts.authorId, authorIds);
    const rows = await db.select().from(networkPosts).where(and(...conditions, filter)).orderBy(desc(networkPosts.id)).limit(21);
    const posts: NetworkPost[] = [];
    for (const row of rows.slice(0, 20)) {
      const post = await deps.toNetworkPost(db, row, auth.account.id);
      if (post) posts.push(post);
    }
    const nextCursor = rows.length > 20 ? rows[19]?.id ?? null : null;
    res.json({ posts, nextCursor });
  }));

  router.get("/feed/preferences", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const [[preference], categories] = await Promise.all([
      db.select().from(networkFeedPreferences).where(eq(networkFeedPreferences.accountId, auth.account.id)).limit(1),
      db.select({ slug: networkCategories.slug, preference: networkFeedCategoryPreferences.preference, expiresAt: networkFeedCategoryPreferences.expiresAt })
        .from(networkFeedCategoryPreferences).innerJoin(networkCategories, eq(networkFeedCategoryPreferences.categoryId, networkCategories.id))
        .where(and(eq(networkFeedCategoryPreferences.accountId, auth.account.id), gt(networkFeedCategoryPreferences.expiresAt, new Date()))),
    ]);
    res.json({ mode: preference?.mode ?? "recommended", categories: categories.map((row) => ({ ...row, expiresAt: row.expiresAt.toISOString() })) });
  }));

  router.patch("/feed/preferences", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const input = parseInput(z.object({
      mode: z.enum(["recommended", "chronological"]).optional(),
      categories: z.array(z.object({ slug: z.string().min(1).max(64), preference: z.enum(["more", "less"]).nullable(), days: z.coerce.number().int().min(1).max(7).default(3) }).strict()).max(9).default([]),
    }).strict(), req.body, fail);
    const db = requireDb();
    await db.transaction(async (tx) => {
      if (input.mode) {
        await tx.insert(networkFeedPreferences).values({ accountId: auth.account.id, mode: input.mode })
          .onDuplicateKeyUpdate({ set: { mode: input.mode, updatedAt: new Date() } });
      }
      for (const setting of input.categories) {
        const [category] = await tx.select({ id: networkCategories.id }).from(networkCategories).where(eq(networkCategories.slug, setting.slug)).limit(1);
        if (!category) fail(400, "invalid_category");
        if (setting.preference === null) {
          await tx.delete(networkFeedCategoryPreferences).where(and(eq(networkFeedCategoryPreferences.accountId, auth.account.id), eq(networkFeedCategoryPreferences.categoryId, category.id)));
        } else {
          const expiresAt = new Date(Date.now() + setting.days * 24 * 60 * 60 * 1000);
          await tx.insert(networkFeedCategoryPreferences).values({ accountId: auth.account.id, categoryId: category.id, preference: setting.preference, expiresAt })
            .onDuplicateKeyUpdate({ set: { preference: setting.preference, expiresAt, updatedAt: new Date() } });
        }
      }
    });
    res.json({ saved: true });
  }));

  router.get("/clubs/:id/prompt", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const clubId = pathId(req.params.id, fail);
    await assertClubMember(db, clubId, auth, fail);
    const now = new Date();
    const [prompt] = await db.select().from(networkClubPrompts)
      .where(and(eq(networkClubPrompts.clubId, clubId), lte(networkClubPrompts.startsAt, now), gt(networkClubPrompts.endsAt, now)))
      .orderBy(desc(networkClubPrompts.createdAt)).limit(1);
    if (!prompt) { res.json({ prompt: null }); return; }
    const [response] = await db.select().from(networkClubPromptResponses)
      .where(and(eq(networkClubPromptResponses.promptId, prompt.id), eq(networkClubPromptResponses.accountId, auth.account.id))).limit(1);
    const responses = await db.select({ id: networkClubPromptResponses.id, accountId: networkClubPromptResponses.accountId, displayName: networkAccounts.displayName, body: networkClubPromptResponses.body, createdAt: networkClubPromptResponses.createdAt })
      .from(networkClubPromptResponses).innerJoin(networkAccounts, eq(networkClubPromptResponses.accountId, networkAccounts.id))
      .where(eq(networkClubPromptResponses.promptId, prompt.id)).orderBy(desc(networkClubPromptResponses.id)).limit(50);
    res.json({ prompt: { ...prompt, startsAt: prompt.startsAt.toISOString(), endsAt: prompt.endsAt.toISOString(), responseCount: responses.length, ownResponse: response?.body ?? null, responses: responses.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) } });
  }));

  router.post("/clubs/:id/prompts", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const clubId = pathId(req.params.id, fail);
    const membership = await assertClubMember(db, clubId, auth, fail);
    if (membership.role !== "owner" && membership.role !== "moderator") fail(403, "club_moderator_required");
    const input = parseInput(z.object({ title: z.string().trim().min(2).max(100), prompt: z.string().trim().min(2).max(500) }).strict(), req.body, fail);
    const now = new Date();
    const [active] = await db.select({ id: networkClubPrompts.id }).from(networkClubPrompts)
      .where(and(eq(networkClubPrompts.clubId, clubId), gt(networkClubPrompts.endsAt, now))).limit(1);
    if (active) fail(409, "club_prompt_already_active");
    const inserted = await db.insert(networkClubPrompts).values({ clubId, creatorId: auth.account.id, title: input.title, prompt: input.prompt, endsAt: new Date(now.getTime() + 7 * 24 * 60 * 60 * 1000) });
    res.status(201).json({ promptId: Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0) });
  }));

  router.post("/club-prompts/:id/responses", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const promptId = pathId(req.params.id, fail);
    const input = parseInput(z.object({ body: z.string().trim().min(1).max(1000) }).strict(), req.body, fail);
    const [prompt] = await db.select().from(networkClubPrompts).where(eq(networkClubPrompts.id, promptId)).limit(1);
    if (!prompt || prompt.startsAt.getTime() > Date.now() || prompt.endsAt.getTime() <= Date.now()) fail(410, "club_prompt_closed");
    await assertClubMember(db, prompt.clubId, auth, fail);
    await db.insert(networkClubPromptResponses).values({ promptId, accountId: auth.account.id, body: input.body })
      .onDuplicateKeyUpdate({ set: { body: input.body, createdAt: new Date() } });
    res.json({ saved: true });
  }));

  router.get("/boards/:scopeType/:scopeId", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const scope = parseInput(z.enum(["club", "conversation"]), req.params.scopeType, fail);
    const scopeId = pathId(req.params.scopeId, fail);
    await authorizeBoard(db, scope, scopeId, auth);
    const [board] = await db.select().from(networkSharedBoards).where(and(eq(networkSharedBoards.scopeType, scope), eq(networkSharedBoards.scopeId, scopeId))).limit(1);
    if (!board) { res.json({ board: null, items: [] }); return; }
    const rows = await db.select({ item: networkSharedBoardItems, displayName: networkAccounts.displayName })
      .from(networkSharedBoardItems).innerJoin(networkAccounts, eq(networkSharedBoardItems.addedBy, networkAccounts.id))
      .where(eq(networkSharedBoardItems.boardId, board.id)).orderBy(desc(networkSharedBoardItems.id)).limit(100);
    const items = [];
    for (const row of rows) {
      if (row.item.postId) {
        const [post] = await db.select().from(networkPosts).where(eq(networkPosts.id, row.item.postId)).limit(1);
        if (!post || post.visibility !== "public" || !(await deps.visiblePost(db, post, auth.account.id))) continue;
      }
      items.push({ ...row.item, createdAt: row.item.createdAt.toISOString(), addedByName: row.displayName });
    }
    res.json({ board: { id: board.id, title: board.title, scopeType: board.scopeType, scopeId }, items });
  }));

  router.post("/boards/:scopeType/:scopeId/items", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const scope = parseInput(z.enum(["club", "conversation"]), req.params.scopeType, fail);
    const scopeId = pathId(req.params.scopeId, fail);
    await authorizeBoard(db, scope, scopeId, auth);
    const input = parseInput(z.object({ postId: z.coerce.number().int().positive().optional(), url: z.string().trim().url().max(2048).optional(), title: z.string().trim().min(1).max(160), note: z.string().trim().max(500).default("") }).strict()
      .refine((value) => !(value.postId && value.url) && (Boolean(value.postId || value.url) || value.note.trim().length > 0), "invalid_board_item"), req.body, fail);
    let safeUrl: string | null = null;
    if (input.url) {
      const url = new URL(input.url);
      if (url.protocol !== "https:" || url.username || url.password) fail(400, "https_url_required");
      safeUrl = url.toString();
    }
    if (input.postId) {
      const [post] = await db.select().from(networkPosts).where(eq(networkPosts.id, input.postId)).limit(1);
      if (!post || post.visibility !== "public" || !(await deps.visiblePost(db, post, auth.account.id))) fail(404, "public_post_not_found");
    }
    let [board] = await db.select().from(networkSharedBoards).where(and(eq(networkSharedBoards.scopeType, scope), eq(networkSharedBoards.scopeId, scopeId))).limit(1);
    if (!board) {
      try {
        const inserted = await db.insert(networkSharedBoards).values({ scopeType: scope, scopeId, creatorId: auth.account.id });
        const id = Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0);
        [board] = await db.select().from(networkSharedBoards).where(eq(networkSharedBoards.id, id)).limit(1);
      } catch {
        [board] = await db.select().from(networkSharedBoards).where(and(eq(networkSharedBoards.scopeType, scope), eq(networkSharedBoards.scopeId, scopeId))).limit(1);
      }
    }
    if (!board) fail(500, "board_create_failed");
    const inserted = await db.insert(networkSharedBoardItems).values({ boardId: board.id, addedBy: auth.account.id, postId: input.postId ?? null, url: safeUrl, title: input.title, note: input.note });
    res.status(201).json({ itemId: Number((inserted as Array<{ insertId?: number }>)[0]?.insertId ?? 0) });
  }));

  router.delete("/boards/:scopeType/:scopeId/items/:itemId", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const scope = parseInput(z.enum(["club", "conversation"]), req.params.scopeType, fail);
    const scopeId = pathId(req.params.scopeId, fail);
    const itemId = pathId(req.params.itemId, fail);
    await authorizeBoard(db, scope, scopeId, auth);
    const [board] = await db.select({ id: networkSharedBoards.id }).from(networkSharedBoards).where(and(eq(networkSharedBoards.scopeType, scope), eq(networkSharedBoards.scopeId, scopeId))).limit(1);
    if (!board) fail(404, "board_item_not_found");
    const [item] = await db.select().from(networkSharedBoardItems).where(and(eq(networkSharedBoardItems.id, itemId), eq(networkSharedBoardItems.boardId, board.id))).limit(1);
    if (!item) fail(404, "board_item_not_found");
    if (item.addedBy !== auth.account.id) fail(403, "board_item_owner_required");
    await db.delete(networkSharedBoardItems).where(eq(networkSharedBoardItems.id, itemId));
    res.json({ removed: true });
  }));
}

