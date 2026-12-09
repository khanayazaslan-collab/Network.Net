import {
  isDiscoverableAccount,
  requiresActiveMediaOwner,
} from "./presentation-access";
import express, {
  type Express,
  type Request,
  type Response,
  type RequestHandler,
} from "express";
import type { Server } from "node:http";
import {
  and,
  desc,
  eq,
  gt,
  inArray,
  isNull,
  lt,
  like,
  ne,
  or,
  sql,
} from "drizzle-orm";
import { z } from "zod";
import {
  networkAccounts,
  networkBlocks,
  networkBootstrap,
  networkCategories,
  networkConversations,
  networkEmailTokens,
  networkEntitlements,
  networkPremiumPayments,
  networkFollows,
  networkInvites,
  networkLikes,
  networkMedia,
  networkMessages,
  networkPosts,
  networkComments,
  networkClubs,
  networkClubMembers,
  networkClubEvents,
  networkClubChannels,
  networkClubMessages,
  networkNotifications,
  networkPushTokens,
  networkPostCategories,
  networkPostInteractions,
  networkPostViews,
  networkFeedCategoryPreferences,
  networkFeedPreferences,
  networkReports,
  networkBetaFeedback,
  networkAccountModerationActions,
  networkSessions,
  networkModerators,
  networkGameScores,
  type NetworkAccount,
} from "../../drizzle/schema";
import {
  NETWORK_CATEGORIES,
  type NetworkCategorySlug,
  type NetworkPost,
  type NetworkUser,
} from "../../shared/network";
import {
  diversifyByCategory,
  exploreScore,
  feedScore,
  interestScore,
  interactionScore,
  qualityScore,
  type RankingEvent,
} from "../../shared/feed-ranking";
import { getPremiumPrice, PREMIUM_PLANS, tierHasAccess } from "../../shared/premium";
import { getNetworkDb, type NetworkDb } from "./db";
import { getNetworkConfig, isMailReady, isMediaReady } from "./config";
import {
  constantTimeEqual,
  displayNameSchema,
  EMAIL_VERIFY_TTL_MS,
  emailSchema,
  hashEmailVerificationCode,
  hashOpaqueToken,
  hashPassword,
  idSchema,
  isExpired,
  normalizeEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordSchema,
  randomOpaqueToken,
  randomEmailVerificationCode,
  SESSION_TTL_MS,
  verifyPassword,
  DUMMY_PASSWORD_HASH,
} from "./security";
import { sendPasswordResetEmail, sendVerificationEmail } from "./mail";
import sharp from "sharp";
import {
  accountCanSeeProfileMedia,
  MEDIA_MIME_TYPES,
  isProfilePurpose,
  isVideoMimeType,
  processAndStoreMedia,
  downloadAndDecryptMedia,
  type MediaMimeType,
  type MediaPurpose,
} from "./media";
import {
  canManageInvites,
  canModerateContent,
  canUseAnimatedProfileMedia,
  getPremiumTier,
  getAccountPermissions,
  getModeratorRecord,
  hasStaffPermission,
  isOwner,
  isActiveAccount,
  ownerCapabilities,
} from "./permissions";
import { isDesignMediaVisible, registerDesignRoutes } from "./design";
import { registerStaffRoutes } from "./staff";
import { registerRoomRoutes, startDirectCallRoom } from "./rooms";
import { registerStreamRoutes } from "./streams";
import { turnstileIsConfigured, verifyTurnstile } from "./captcha";
import { consumeRateLimitBucket, type RateLimitBucket } from "./rate-limit";
import { rateLimit, originGuard, guardSummary, recordSecurityEvent } from "./security-guard";
import {
  clearWebSessionCookies,
  createCsrfToken,
  isBrowserRequest,
  sessionTokenFromCookie,
  setWebSessionCookies,
  csrfViolation,
} from "./web-session";
import { registerCommunityRoutes } from "./community";
import { registerGameRoutes } from "./games";
import {
  getIyzicoConfig,
  iyzicoRequest,
  verifyIyzicoSubscriptionWebhook,
} from "./iyzico";

const GENERIC_RECOVERY_MESSAGE =
  "Hesap uygunsa e-posta kısa süre içinde gönderilir.";
const GENERIC_REGISTRATION_MESSAGE =
  "Kayıt alındı. E-postana gönderilen 6 haneli kodu girerek hesabını doğrula.";
const NETWORK_VERSION = "network-1.1.2";

type SessionAuth = {
  account: NetworkAccount;
  session: typeof networkSessions.$inferSelect;
  rawToken: string;
};

class HttpError extends Error {
  constructor(
    public readonly status: number,
    public readonly code: string,
  ) {
    super(code);
  }
}

/**
 * Hata kodunu (drizzle sarmalayıcısı dahil) iç içe cause zincirinden çıkarır.
 * Drizzle, sürücü hatasını `cause` içinde taşır; yalnızca üst seviyeye bakmak
 * veritabanı kesintisini 500 olarak gösteriyordu.
 */
export function errorCode(error: unknown): string {
  let current: unknown = error;
  for (let depth = 0; depth < 5 && current; depth += 1) {
    if (typeof current === "object" && current !== null && "code" in current) {
      const value = (current as { code?: unknown }).code;
      if (typeof value === "string" && value) return value;
    }
    current =
      typeof current === "object" && current !== null && "cause" in current
        ? (current as { cause?: unknown }).cause
        : undefined;
  }
  return "unknown";
}

function fail(status: number, code: string): never {
  throw new HttpError(status, code);
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    fail(400, result.error.issues[0]?.message ?? "invalid_input");
  return result.data;
}

type NotificationKind = "message" | "like" | "comment" | "follow" | "call";

async function createAccountNotification(
  db: NetworkDb,
  input: { accountId: number; actorId: number; kind: NotificationKind; entityId?: number },
): Promise<void> {
  if (input.accountId === input.actorId) return;
  await db.insert(networkNotifications).values({
    accountId: input.accountId,
    actorId: input.actorId,
    kind: input.kind,
    entityId: input.entityId ?? null,
  });
  const tokens = await db
    .select({ token: networkPushTokens.token, soundEnabled: networkPushTokens.soundEnabled, notificationPreferences: networkPushTokens.notificationPreferences, quietStart: networkPushTokens.quietStart, quietEnd: networkPushTokens.quietEnd })
    .from(networkPushTokens)
    .where(eq(networkPushTokens.accountId, input.accountId))
    .limit(100);
  if (!tokens.length) return;
  const titleByKind: Record<NotificationKind, string> = {
    message: "Yeni mesaj",
    like: "Yeni beğeni",
    comment: "Yeni yorum",
    follow: "Yeni takipçi",
    call: "Gelen arama",
  };
  const bodyByKind: Record<NotificationKind, string> = {
    message: "Bir üye sana mesaj gönderdi.",
    like: "Bir üye gönderini beğendi.",
    comment: "Bir üye gönderine yorum yaptı.",
    follow: "Bir üye seni takip etmeye başladı.",
    call: "Bir üye seni arıyor.",
  };
  const isQuiet = (start: string | null, end: string | null) => {
    if (!start || !end) return false;
    const [sh, sm] = start.split(":").map(Number); const [eh, em] = end.split(":").map(Number);
    const now = new Date(); const current = now.getHours() * 60 + now.getMinutes(); const from = sh * 60 + sm; const to = eh * 60 + em;
    return from === to ? false : from < to ? current >= from && current < to : current >= from || current < to;
  };
  const eligible = tokens.filter(({ notificationPreferences, quietStart, quietEnd }) => {
    try { const preferences = JSON.parse(notificationPreferences) as { enabled?: Record<string, boolean> }; return preferences.enabled?.[input.kind] !== false && !isQuiet(quietStart, quietEnd); }
    catch { return !isQuiet(quietStart, quietEnd); }
  });
  const entries = eligible.map(({ token, soundEnabled, notificationPreferences }) => {
    let sound = soundEnabled;
    try { sound = sound && (JSON.parse(notificationPreferences) as { sounds?: Record<string, boolean> }).sounds?.[input.kind] !== false; } catch { /* Old token records use the global sound preference. */ }
    return ({
    to: token,
    title: titleByKind[input.kind],
    body: bodyByKind[input.kind],
    ...(sound
      ? { sound: input.kind === "call" ? "incoming_call.wav" : "default" }
      : {}),
    channelId: input.kind === "call" && sound ? "network-calls" : "default",
    priority: "high",
    data: { kind: input.kind, entityId: input.entityId ?? null },
  });
  });
  void fetch("https://exp.host/--/api/v2/push/send", {
    method: "POST",
    headers: { "Content-Type": "application/json", Accept: "application/json" },
    body: JSON.stringify(entries),
    signal: AbortSignal.timeout(5000),
  })
    .then(async (response) => {
      if (!response.ok) return;
      const result = await response.json() as {
        data?: Array<{ status?: string; details?: { error?: string } }>;
      };
      const invalid = (result.data ?? [])
        .map((ticket, index) => ticket.details?.error === "DeviceNotRegistered" ? eligible[index]?.token : null)
        .filter((token): token is string => Boolean(token));
      if (invalid.length)
        await db.delete(networkPushTokens).where(inArray(networkPushTokens.token, invalid));
    })
    .catch(() => undefined);
}

function getId(value: unknown): number {
  return parse(idSchema, value);
}

function insertedId(result: unknown): number {
  const first = (result as Array<{ insertId?: number }>)[0];
  return Number(first?.insertId ?? 0);
}

function affectedRows(result: unknown): number {
  const first = (result as Array<{ affectedRows?: number }>)[0];
  return Number(first?.affectedRows ?? 0);
}

function premiumExpiry(value: unknown, period: "monthly" | "yearly"): Date {
  const parsed =
    typeof value === "number" ||
    (typeof value === "string" && /^\d+$/.test(value))
      ? new Date(Number(value))
      : typeof value === "string"
        ? new Date(value)
        : new Date(Number.NaN);
  if (Number.isFinite(parsed.getTime()) && parsed.getTime() > Date.now())
    return parsed;
  const fallback = new Date();
  fallback.setMonth(fallback.getMonth() + (period === "yearly" ? 12 : 1));
  return fallback;
}

function bearerToken(req: Request): string {
  const value = req.headers.authorization;
  if (typeof value !== "string" || !/^Bearer\s+\S+$/.test(value)) {
    fail(401, "authentication_required");
  }
  return value.slice("Bearer".length).trim();
}

function requireDb(): NetworkDb {
  const db = getNetworkDb();
  if (!db) fail(503, "database_not_ready");
  return db;
}

function asyncRoute(
  handler: (req: Request, res: Response) => Promise<void>,
): RequestHandler {
  return (req, res, next) => {
    void handler(req, res).catch(next);
  };
}

function isDuplicateError(error: unknown): boolean {
  return Boolean(
    error &&
    typeof error === "object" &&
    "code" in error &&
    (error as { code?: string }).code === "ER_DUP_ENTRY",
  );
}

// Hız limitleri güvenlik duvarından (security-guard) gelir: IP başına kaba kuvvet
// koruması + giriş yapmış hesap başına ayrı sınır. Kova anahtarları bu modülde
// tutulur ve bellek tavanıyla sınırlandırılır.
const standardRateLimit = rateLimit({ windowMs: 60_000, limit: 120, principalLimit: 240, scope: "standard" });
const authRateLimit = rateLimit({ windowMs: 60_000, limit: 12, principalLimit: 12, scope: "auth" });
// Parola/e-posta denemeleri için daha sıkı sınır: 10 dakikada 10 deneme / IP.
const credentialRateLimit = rateLimit({ windowMs: 600_000, limit: 10, principalLimit: 10, scope: "credential" });
const mediaRateLimit = rateLimit({ windowMs: 60_000, limit: 30, principalLimit: 60, scope: "media" });
const callRateLimit = rateLimit({ windowMs: 60_000, limit: 20, principalLimit: 20, scope: "call" });

async function getAccountById(
  db: NetworkDb,
  id: number,
): Promise<NetworkAccount | undefined> {
  const rows = await db
    .select()
    .from(networkAccounts)
    .where(eq(networkAccounts.id, id))
    .limit(1);
  return rows[0];
}

async function hasFollow(
  db: NetworkDb,
  followerId: number,
  followingId: number,
): Promise<boolean> {
  const rows = await db
    .select({ id: networkFollows.id })
    .from(networkFollows)
    .where(
      and(
        eq(networkFollows.followerId, followerId),
        eq(networkFollows.followingId, followingId),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function isBlockedBetween(
  db: NetworkDb,
  firstId: number,
  secondId: number,
): Promise<boolean> {
  const rows = await db
    .select({ id: networkBlocks.id })
    .from(networkBlocks)
    .where(
      or(
        and(
          eq(networkBlocks.blockerId, firstId),
          eq(networkBlocks.blockedId, secondId),
        ),
        and(
          eq(networkBlocks.blockerId, secondId),
          eq(networkBlocks.blockedId, firstId),
        ),
      ),
    )
    .limit(1);
  return rows.length > 0;
}

async function assertNotBlocked(
  db: NetworkDb,
  firstId: number,
  secondId: number,
): Promise<void> {
  if (await isBlockedBetween(db, firstId, secondId)) fail(403, "blocked");
}

async function countFollowers(db: NetworkDb, id: number): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(networkFollows)
    .where(eq(networkFollows.followingId, id));
  return Number(rows[0]?.count ?? 0);
}

async function countFollowing(db: NetworkDb, id: number): Promise<number> {
  const rows = await db
    .select({ count: sql<number>`count(*)` })
    .from(networkFollows)
    .where(eq(networkFollows.followerId, id));
  return Number(rows[0]?.count ?? 0);
}

async function getClubMemberRole(
  db: NetworkDb,
  clubId: number,
  accountId: number,
): Promise<"owner" | "moderator" | "member" | null> {
  const rows = await db
    .select({ role: networkClubMembers.role })
    .from(networkClubMembers)
    .where(and(
      eq(networkClubMembers.clubId, clubId),
      eq(networkClubMembers.accountId, accountId),
    ))
    .limit(1);
  return rows[0]?.role ?? null;
}

const clubPasswordFailures = new Map<string, RateLimitBucket>();

/**
 * Kulüp kilodluysa (parolalı) ve kullanıcı üye değilse kanal içeriği görünmez.
 * Önceden yalnızca kulüp listesinde "locked" gösteriliyordu; kanal mesajları
 * doğrudan kanal kimliğiyle okunabiliyordu. Bu kontrol o boşluğu kapatır.
 */
async function assertClubVisible(
  db: NetworkDb,
  clubId: number,
  account: Pick<NetworkAccount, "id" | "role" | "username">,
): Promise<void> {
  const role = await getClubRole(db, clubId, account);
  if (role) return;
  const [club] = await db
    .select({ passwordHash: networkClubs.passwordHash })
    .from(networkClubs)
    .where(eq(networkClubs.id, clubId))
    .limit(1);
  if (!club) fail(404, "club_not_found");
  if (club.passwordHash) fail(403, "club_password_required");
}

/**
 * Kulüp içi rol. Sahip (Docka) ve site yöneticisi her kulüpte "owner" sayılır.
 * Platform "moderator" rolü kulüp moderatörlüğü VERMEZ: o yetki yalnızca kulüp
 * üyelik tablosundaki role bağlıdır (yetki yükseltme açığını kapatır).
 */
async function getClubRole(
  db: NetworkDb,
  clubId: number,
  account: Pick<NetworkAccount, "id" | "role" | "username">,
): Promise<"owner" | "moderator" | "member" | null> {
  if (isOwner(account) || account.role === "admin") return "owner";
  return getClubMemberRole(db, clubId, account.id);
}

async function toNetworkUser(
  db: NetworkDb,
  account: NetworkAccount,
  viewerId: number,
): Promise<NetworkUser> {
  const owner = viewerId === account.id;
  const following = owner ? false : await hasFollow(db, viewerId, account.id);
  const canSeePrivateFields =
    owner || account.profileVisibility === "public" || following;
  const permissions = await getAccountPermissions(db, account);
  const moderator = await getModeratorRecord(db, account.id);
  const capabilities = ownerCapabilities(account);
  const premiumTier = await getPremiumTier(db, account);
  return {
    id: account.id,
    email: owner && account.email ? account.email : undefined,
    username: account.username ?? undefined,
    displayName: account.displayName,
    bio: canSeePrivateFields ? account.bio : "",
    avatarId: canSeePrivateFields ? account.avatarId : null,
    coverId: canSeePrivateFields ? account.coverId : null,
    theme: owner ? account.theme : "light",
    profileVisibility: account.profileVisibility,
    messagePrivacy: account.messagePrivacy,
    role: account.role as NetworkUser["role"],
    permissions,
    badgeMediaId: moderator?.badgeMediaId ?? null,
    emailVerified: account.emailVerified,
    ...capabilities,
    premiumTier,
    canUseAnimatedProfileMedia:
      owner && (await canUseAnimatedProfileMedia(db, account)),
    canEditContent:
      capabilities.canEditContent || permissions.includes("content.moderate"),
    following,
    restricted: !canSeePrivateFields,
    followerCount: await countFollowers(db, account.id),
    followingCount: await countFollowing(db, account.id),
  };
}

/**
 * Oturum belirteci: mobil istemci `Authorization: Bearer ...`, web ise HttpOnly
 * çerez kullanır. Çerezle gelen durum değiştiren isteklerde CSRF belirteci
 * zorunludur (web-session.ts).
 */
async function authenticate(req: Request): Promise<SessionAuth> {
  const cookieToken = sessionTokenFromCookie(req);
  const headerToken = typeof req.headers.authorization === "string" ? req.headers.authorization : "";
  const usingCookie = !headerToken && Boolean(cookieToken);
  const rawToken = usingCookie ? cookieToken! : bearerToken(req);
  if (usingCookie) {
    const violation = csrfViolation(req, rawToken);
    if (violation) {
      recordSecurityEvent(req, "csrf_rejected");
      fail(403, violation);
    }
  }
  // Belirteç biçimi veritabanına gitmeden doğrulanır: veritabanı kapalıyken
  // sahte belirteç 503 değil 401 almalı, geçerli biçimli belirteç 503 almalı.
  if (!/^[A-Za-z0-9_-]{20,512}$/.test(rawToken)) fail(401, "invalid_session");
  const db = requireDb();
  const tokenHash = hashOpaqueToken(rawToken);
  const sessions = await db
    .select()
    .from(networkSessions)
    .where(eq(networkSessions.tokenHash, tokenHash))
    .limit(1);
  const session = sessions[0];
  if (!session || session.revokedAt || isExpired(session.expiresAt))
    fail(401, "invalid_session");
  const account = await getAccountById(db, session.accountId);
  if (!account) fail(401, "invalid_session");
  if (account.disabled) fail(403, "account_disabled");
  if (!isActiveAccount(account)) fail(403, "email_not_verified");
  if (
    account.role === "moderator" &&
    !(await getModeratorRecord(db, account.id))
  ) {
    fail(403, "account_disabled");
  }
  await db
    .update(networkSessions)
    .set({ lastSeenAt: new Date() })
    .where(eq(networkSessions.id, session.id));
  return { account, session, rawToken };
}

async function authenticateContentModerator(
  req: Request,
): Promise<SessionAuth> {
  const auth = await authenticate(req);
  if (!(await canModerateContent(requireDb(), auth.account)))
    fail(403, "permission_required");
  return auth;
}

async function authenticateInviteManager(req: Request): Promise<SessionAuth> {
  const auth = await authenticate(req);
  if (!(await canManageInvites(requireDb(), auth.account)))
    fail(403, "permission_required");
  return auth;
}

async function createSession(
  db: NetworkDb,
  accountId: number,
): Promise<string> {
  const token = randomOpaqueToken(32);
  await db.insert(networkSessions).values({
    accountId,
    tokenHash: hashOpaqueToken(token),
    expiresAt: new Date(Date.now() + SESSION_TTL_MS),
  });
  return token;
}

async function createEmailToken(
  db: NetworkDb,
  accountId: number,
  kind: "verify" | "reset",
  ttlMs: number,
): Promise<string> {
  const token =
    kind === "verify" ? randomEmailVerificationCode() : randomOpaqueToken(32);
  const now = new Date();
  await db
    .update(networkEmailTokens)
    .set({ usedAt: now })
    .where(
      and(
        eq(networkEmailTokens.accountId, accountId),
        eq(networkEmailTokens.kind, kind),
        isNull(networkEmailTokens.usedAt),
      ),
    );
  await db.insert(networkEmailTokens).values({
    accountId,
    kind,
    tokenHash:
      kind === "verify"
        ? hashEmailVerificationCode(accountId, token)
        : hashOpaqueToken(token),
    expiresAt: new Date(Date.now() + ttlMs),
  });
  return token;
}

async function visiblePost(
  db: NetworkDb,
  post: typeof networkPosts.$inferSelect,
  viewerId: number,
): Promise<boolean> {
  if (post.deletedAt) return false;
  const author = await getAccountById(db, post.authorId);
  if (!author || !isActiveAccount(author)) return false;
  if (author.id === viewerId) return true;
  if (await isBlockedBetween(db, author.id, viewerId)) return false;
  if (
    author.profileVisibility === "private" &&
    !(await hasFollow(db, viewerId, author.id))
  )
    return false;
  if (post.visibility === "private") return false;
  if (post.visibility === "followers")
    return hasFollow(db, viewerId, author.id);
  return true;
}

async function toNetworkPost(
  db: NetworkDb,
  post: typeof networkPosts.$inferSelect,
  viewerId: number,
  ownerModeration = false,
): Promise<NetworkPost | null> {
  if (!ownerModeration && !(await visiblePost(db, post, viewerId))) return null;
  const author = await getAccountById(db, post.authorId);
  if (!author) return null;
  let mediaId = post.mediaId;
  let mediaKind: "image" | "video" | undefined;
  if (mediaId) {
    const media = await db
      .select({ id: networkMedia.id, mimeType: networkMedia.mimeType })
      .from(networkMedia)
      .where(and(eq(networkMedia.id, mediaId), isNull(networkMedia.deletedAt)))
      .limit(1);
    if (!media.length) mediaId = null;
    else mediaKind = isVideoMimeType(media[0].mimeType) ? "video" : "image";
  }
  const likes = await db
    .select({ count: sql<number>`count(*)` })
    .from(networkLikes)
    .where(eq(networkLikes.postId, post.id));
  const liked = await db
    .select({ id: networkLikes.id })
    .from(networkLikes)
    .where(
      and(
        eq(networkLikes.postId, post.id),
        eq(networkLikes.accountId, viewerId),
      ),
    )
    .limit(1);
  const categoryRows = await db
    .select({ slug: networkCategories.slug })
    .from(networkPostCategories)
    .innerJoin(
      networkCategories,
      eq(networkPostCategories.categoryId, networkCategories.id),
    )
    .where(eq(networkPostCategories.postId, post.id));
  const knownCategorySlugs = new Set<string>(
    NETWORK_CATEGORIES.map((category) => category.slug),
  );
  const categories = categoryRows
    .map((row) => row.slug)
    .filter((slug): slug is NetworkCategorySlug =>
      knownCategorySlugs.has(slug),
    );
  return {
    id: post.id,
    author: await toNetworkUser(db, author, viewerId),
    body: post.body,
    mediaId,
    mediaKind,
    visibility: post.visibility,
    createdAt: post.createdAt.toISOString(),
    liked: liked.length > 0,
    likeCount: Number(likes[0]?.count ?? 0),
    categories: categories.length ? categories : ["general"],
  };
}

async function getVisiblePosts(
  db: NetworkDb,
  viewerId: number,
  predicate?: (post: typeof networkPosts.$inferSelect) => boolean,
): Promise<NetworkPost[]> {
  const posts = await db
    .select()
    .from(networkPosts)
    .where(isNull(networkPosts.deletedAt))
    .orderBy(desc(networkPosts.createdAt))
    .limit(200);
  const result: NetworkPost[] = [];
  for (const post of posts) {
    if (predicate && !predicate(post)) continue;
    const mapped = await toNetworkPost(db, post, viewerId);
    if (mapped) result.push(mapped);
    if (result.length >= 100) break;
  }
  return result;
}

async function getFollowingFeed(
  db: NetworkDb,
  viewerId: number,
): Promise<NetworkPost[]> {
  const follows = await db
    .select({ id: networkFollows.followingId })
    .from(networkFollows)
    .where(eq(networkFollows.followerId, viewerId));
  const authorIds = [...new Set(follows.map((row) => row.id))];
  if (!authorIds.length) return [];

  const candidateRows = await db
    .select()
    .from(networkPosts)
    .where(
      and(
        inArray(networkPosts.authorId, authorIds),
        isNull(networkPosts.deletedAt),
      ),
    )
    .orderBy(desc(networkPosts.createdAt))
    .limit(500);
  const candidateIds = candidateRows.map((post) => post.id);
  if (!candidateIds.length) return [];

  const [outboundRows, inboundRows, views, postCategoryRows, categoryPreferences] = await Promise.all([
    db
      .select({
        authorId: networkPosts.authorId,
        kind: networkPostInteractions.kind,
        createdAt: networkPostInteractions.createdAt,
        dwellMs: networkPostInteractions.dwellMs,
      })
      .from(networkPostInteractions)
      .innerJoin(
        networkPosts,
        eq(networkPostInteractions.postId, networkPosts.id),
      )
      .where(
        and(
          eq(networkPostInteractions.accountId, viewerId),
          inArray(networkPosts.authorId, authorIds),
        ),
      )
      .limit(5_000),
    db
      .select({
        accountId: networkPostInteractions.accountId,
        kind: networkPostInteractions.kind,
        createdAt: networkPostInteractions.createdAt,
        dwellMs: networkPostInteractions.dwellMs,
      })
      .from(networkPostInteractions)
      .innerJoin(
        networkPosts,
        eq(networkPostInteractions.postId, networkPosts.id),
      )
      .where(
        and(
          eq(networkPosts.authorId, viewerId),
          inArray(networkPostInteractions.accountId, authorIds),
        ),
      )
      .limit(5_000),
    db
      .select({
        postId: networkPostViews.postId,
        seenCount: networkPostViews.seenCount,
        lastSeenAt: networkPostViews.lastSeenAt,
      })
      .from(networkPostViews)
      .where(
        and(
          eq(networkPostViews.accountId, viewerId),
          inArray(networkPostViews.postId, candidateIds),
        ),
      ),
    db
      .select({ postId: networkPostCategories.postId, category: networkCategories.slug })
      .from(networkPostCategories)
      .innerJoin(networkCategories, eq(networkPostCategories.categoryId, networkCategories.id))
      .where(inArray(networkPostCategories.postId, candidateIds)),
    db
      .select({ category: networkCategories.slug, preference: networkFeedCategoryPreferences.preference })
      .from(networkFeedCategoryPreferences)
      .innerJoin(networkCategories, eq(networkFeedCategoryPreferences.categoryId, networkCategories.id))
      .where(and(eq(networkFeedCategoryPreferences.accountId, viewerId), gt(networkFeedCategoryPreferences.expiresAt, new Date()))),
  ]);

  const outboundByAuthor = new Map<number, RankingEvent[]>();
  const inboundByAuthor = new Map<number, RankingEvent[]>();
  for (const row of outboundRows) {
    const events = outboundByAuthor.get(row.authorId) ?? [];
    events.push({
      kind: row.kind,
      createdAt: row.createdAt,
      dwellMs: row.dwellMs,
    });
    outboundByAuthor.set(row.authorId, events);
  }
  for (const row of inboundRows) {
    const events = inboundByAuthor.get(row.accountId) ?? [];
    events.push({
      kind: row.kind,
      createdAt: row.createdAt,
      dwellMs: row.dwellMs,
    });
    inboundByAuthor.set(row.accountId, events);
  }
  const viewsByPost = new Map(views.map((view) => [view.postId, view]));
  const categoriesByPost = new Map<number, string[]>();
  for (const row of postCategoryRows) {
    const categories = categoriesByPost.get(row.postId) ?? [];
    categories.push(row.category);
    categoriesByPost.set(row.postId, categories);
  }
  const preferenceByCategory = new Map(categoryPreferences.map((row) => [row.category, row.preference]));
  const now = new Date();
  const scored: Array<{ post: NetworkPost; score: number }> = [];
  for (const row of candidateRows) {
    const post = await toNetworkPost(db, row, viewerId);
    if (!post) continue;
    const view = viewsByPost.get(row.id);
    const baseScore = feedScore({
      interaction: interactionScore(
        outboundByAuthor.get(row.authorId) ?? [],
        inboundByAuthor.get(row.authorId) ?? [],
        now,
      ),
      createdAt: row.createdAt,
      seenCount: view?.seenCount ?? 0,
      lastSeenAt: view?.lastSeenAt,
      now,
    });
    const categories = categoriesByPost.get(row.id) ?? [];
    const preferenceWeight = categories.length
      ? categories.reduce((sum, category) => sum + (preferenceByCategory.get(category) === "more" ? 2.2 : preferenceByCategory.get(category) === "less" ? 0.3 : 1), 0) / categories.length
      : 1;
    const score = baseScore * preferenceWeight;
    if (score > 0) scored.push({ post, score });
  }
  return scored
    .sort((a, b) => b.score - a.score || b.post.id - a.post.id)
    .slice(0, 30)
    .map(({ post }) => post);
}

async function getChronologicalFeed(
  db: NetworkDb,
  viewerId: number,
  before?: number,
): Promise<{ posts: NetworkPost[]; nextCursor: number | null }> {
  const follows = await db.select({ id: networkFollows.followingId })
    .from(networkFollows).where(eq(networkFollows.followerId, viewerId));
  const authorIds = [...new Set(follows.map((row) => row.id))];
  if (!authorIds.length) return { posts: [], nextCursor: null };
  const conditions = [inArray(networkPosts.authorId, authorIds), isNull(networkPosts.deletedAt)];
  if (before) conditions.push(lt(networkPosts.id, before));
  const candidates = await db.select().from(networkPosts).where(and(...conditions))
    .orderBy(desc(networkPosts.id)).limit(500);
  const posts: NetworkPost[] = [];
  let lastScannedId: number | null = null;
  for (const candidate of candidates) {
    lastScannedId = candidate.id;
    const post = await toNetworkPost(db, candidate, viewerId);
    if (post) posts.push(post);
    if (posts.length >= 21) break;
  }
  return {
    posts: posts.slice(0, 20),
    nextCursor: posts.length > 20 ? posts[19]?.id ?? null : candidates.length === 500 ? lastScannedId : null,
  };
}

async function getExplorePosts(
  db: NetworkDb,
  viewerId: number,
  query: string,
): Promise<NetworkPost[]> {
  const normalizedQuery = query.trim().toLowerCase();
  const posts = await getVisiblePosts(db, viewerId, (post) => {
    if (!normalizedQuery) return true;
    return post.body.toLowerCase().includes(normalizedQuery);
  });
  if (!posts.length) return [];
  const postIds = posts.map((post) => post.id);
  const [interestRows, interactionRows, viewRows, viewerViews, followRows] =
    await Promise.all([
      db
        .select({
          category: networkCategories.slug,
          kind: networkPostInteractions.kind,
          createdAt: networkPostInteractions.createdAt,
          dwellMs: networkPostInteractions.dwellMs,
        })
        .from(networkPostInteractions)
        .innerJoin(
          networkPostCategories,
          eq(networkPostInteractions.postId, networkPostCategories.postId),
        )
        .innerJoin(
          networkCategories,
          eq(networkPostCategories.categoryId, networkCategories.id),
        )
        .where(eq(networkPostInteractions.accountId, viewerId))
        .limit(5_000),
      db
        .select({
          postId: networkPostInteractions.postId,
          kind: networkPostInteractions.kind,
          count: sql<number>`count(*)`,
        })
        .from(networkPostInteractions)
        .where(inArray(networkPostInteractions.postId, postIds))
        .groupBy(networkPostInteractions.postId, networkPostInteractions.kind),
      db
        .select({
          postId: networkPostViews.postId,
          views: sql<number>`sum(${networkPostViews.seenCount})`,
        })
        .from(networkPostViews)
        .where(inArray(networkPostViews.postId, postIds))
        .groupBy(networkPostViews.postId),
      db
        .select({
          postId: networkPostViews.postId,
          seenCount: networkPostViews.seenCount,
          lastSeenAt: networkPostViews.lastSeenAt,
        })
        .from(networkPostViews)
        .where(
          and(
            eq(networkPostViews.accountId, viewerId),
            inArray(networkPostViews.postId, postIds),
          ),
        ),
      db
        .select({ id: networkFollows.followingId })
        .from(networkFollows)
        .where(eq(networkFollows.followerId, viewerId)),
    ]);
  const eventsByCategory = new Map<string, RankingEvent[]>();
  for (const row of interestRows) {
    const events = eventsByCategory.get(row.category) ?? [];
    events.push({
      kind: row.kind,
      createdAt: row.createdAt,
      dwellMs: row.dwellMs,
    });
    eventsByCategory.set(row.category, events);
  }
  const now = new Date();
  const interests = Object.fromEntries(
    NETWORK_CATEGORIES.map(({ slug }) => [
      slug,
      interestScore(eventsByCategory.get(slug) ?? [], now),
    ]),
  );
  const preferenceRows = await db
    .select({ category: networkCategories.slug, preference: networkFeedCategoryPreferences.preference })
    .from(networkFeedCategoryPreferences)
    .innerJoin(networkCategories, eq(networkFeedCategoryPreferences.categoryId, networkCategories.id))
    .where(and(
      eq(networkFeedCategoryPreferences.accountId, viewerId),
      gt(networkFeedCategoryPreferences.expiresAt, now),
    ));
  for (const row of preferenceRows) {
    if (row.preference === "more") interests[row.category] *= 2.2;
    else interests[row.category] *= 0.3;
  }
  const countsByPost = new Map<number, Record<string, number>>();
  for (const row of interactionRows) {
    const counts = countsByPost.get(row.postId) ?? {};
    counts[row.kind] = Number(row.count);
    countsByPost.set(row.postId, counts);
  }
  const viewsByPost = new Map(
    viewRows.map((row) => [row.postId, Number(row.views)]),
  );
  const viewerViewsByPost = new Map(
    viewerViews.map((row) => [row.postId, row]),
  );
  const followedAuthors = new Set(followRows.map((row) => row.id));
  const ranked = posts
    .map((post) => {
      const counts = countsByPost.get(post.id) ?? {};
      const engagement =
        post.likeCount +
        (counts.click ?? 0) * 1.5 +
        (counts.comment ?? 0) * 3 +
        (counts.share ?? 0) * 4 +
        (counts.save ?? 0) * 4 +
        (counts.read ?? 0) * 2;
      const viewerView = viewerViewsByPost.get(post.id);
      const score = exploreScore({
        categories: post.categories,
        interests,
        quality: qualityScore(engagement, viewsByPost.get(post.id) ?? 0),
        createdAt: post.createdAt,
        followsAuthor: followedAuthors.has(post.author.id),
        seenCount: viewerView?.seenCount ?? 0,
        lastSeenAt: viewerView?.lastSeenAt,
        now,
      });
      return { ...post, score };
    })
    .filter((post) => post.score > 0);
  // New/small communities have little interaction data, so recommendation
  // scores can all be zero. Keep discovery useful by falling back to recent,
  // already visibility-filtered posts instead of showing an empty feed.
  if (ranked.length === 0) return posts.slice(0, 24);
  return diversifyByCategory(
    ranked,
    NETWORK_CATEGORIES.map(({ slug }) => slug),
    interests,
    24,
  );
}

async function getConversationForUser(
  db: NetworkDb,
  id: number,
  userId: number,
) {
  const rows = await db
    .select()
    .from(networkConversations)
    .where(
      and(
        eq(networkConversations.id, id),
        or(
          eq(networkConversations.userOneId, userId),
          eq(networkConversations.userTwoId, userId),
        ),
      ),
    )
    .limit(1);
  return rows[0];
}

async function assertConversationAccess(
  db: NetworkDb,
  conversation: typeof networkConversations.$inferSelect,
  auth: SessionAuth,
): Promise<NetworkAccount> {
  const otherId =
    conversation.userOneId === auth.account.id
      ? conversation.userTwoId
      : conversation.userOneId;
  const other = await getAccountById(db, otherId);
  if (!other || !isActiveAccount(other)) fail(403, "recipient_unavailable");
  await assertNotBlocked(db, auth.account.id, other.id);
  if (
    other.messagePrivacy === "followers" &&
    !(await hasFollow(db, auth.account.id, other.id))
  ) {
    fail(403, "recipient_accepts_followers_only");
  }
  return other;
}

function userIdFromParams(req: Request): number {
  return getId(req.params.id);
}

const setupBody = z.object({
  setupKey: z.string().min(1).max(512),
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});
const registerBody = z.object({
  inviteToken: z.string().min(16).max(512).optional(),
  captchaToken: z.string().min(1).max(4096).optional(),
  email: emailSchema,
  password: passwordSchema,
  displayName: displayNameSchema,
});
const loginBody = z.object({
  email: z.string().trim().min(1).max(320),
  password: z.string().max(PASSWORD_MAX_LENGTH),
});
const emailBody = z.object({ email: emailSchema });
const tokenBody = z.object({ token: z.string().min(16).max(512) });
const verificationBody = z.object({
  email: emailSchema,
  code: z
    .string()
    .trim()
    .regex(/^\d{6}$/),
});
const resetBody = z.object({
  token: z.string().min(16).max(512),
  password: passwordSchema,
});
const postBody = z
  .object({
    body: z.string().trim().max(2_000).default(""),
    mediaId: idSchema.optional(),
    visibility: z.enum(["public", "followers", "private"]).default("public"),
    categories: z
      .array(
        z.enum([
          "general",
          "technology",
          "art",
          "culture",
          "science",
          "sports",
          "travel",
          "food",
          "lifestyle",
        ]),
      )
      .min(1)
      .max(3)
      .default(["general"]),
  })
  .refine(
    (post) => new Set(post.categories).size === post.categories.length,
    "duplicate_categories",
  )
  .refine((post) => Boolean(post.body || post.mediaId), "empty_post");
const patchMeBody = z
  .object({
    displayName: displayNameSchema.optional(),
    bio: z.string().max(2_000).optional(),
    avatarId: idSchema.nullable().optional(),
    coverId: idSchema.nullable().optional(),
    theme: z.enum(["light", "dark"]).optional(),
    profileVisibility: z.enum(["public", "private"]).optional(),
    messagePrivacy: z.enum(["members", "followers"]).optional(),
  })
  .refine(
    (value) => Object.keys(value).length > 0,
    "at_least_one_field_required",
  );
const changePasswordBody = z.object({
  currentPassword: z.string().max(PASSWORD_MAX_LENGTH),
  password: passwordSchema,
});
const mediaBody = z
  .object({
    data: z.string().min(8),
    mimeType: z.enum(MEDIA_MIME_TYPES),
    purpose: z.enum(["post", "avatar", "cover", "badge", "design"]),
  })
  .refine((v) => !isVideoMimeType(v.mimeType) || v.purpose === "post", {
    message: "video_only_for_posts",
  });
const messageBody = z.object({ body: z.string().trim().min(1).max(2_000) });
const reportBody = z
  .object({
    userId: idSchema.optional(),
    postId: idSchema.optional(),
    reason: z.string().trim().min(1).max(160),
    details: z.string().max(2_000).optional(),
  })
  .refine(
    (value) => value.userId !== undefined || value.postId !== undefined,
    "report_target_required",
  );
const inviteBody = z.object({
  days: z.coerce.number().int().min(1).max(30).default(7),
});

export type NetworkRouteDeps = {
  /** CORS ile aynı kaynak politikası: yazma isteklerinde Origin doğrulanır. */
  originPolicy?: (origin: string, req: Request) => boolean;
  /** Geriye dönük uyumluluk: HTTP sunucusu verilirse oda yönlendirmesi kurulur. */
  server?: Server;
};

export function registerNetworkRoutes(
  app: Express,
  deps: NetworkRouteDeps = {},
): void {
  const { server } = deps;
  const router = express.Router();
  // Oda uç noktaları sık polling yapar; kendi (daha yüksek) sınırını rooms.ts uygular.
  router.use((req, res, next) => {
    if (req.path.startsWith("/rooms")) {
      next();
      return;
    }
    standardRateLimit(req, res, next);
  });
  // Yazma isteklerinde Origin doğrulaması (CSRF savunması). Origin yoksa istek
  // bearer token ile doğrulanır; tarayıcı çerezleri için Origin zorunludur.
  router.use(
    originGuard(
      deps.originPolicy ??
        ((origin, req) => {
          // Politika verilmediyse yalnızca aynı kaynak (same-origin) kabul edilir.
          try {
            const parsed = new URL(origin);
            return (
              parsed.origin === origin &&
              parsed.host.toLowerCase() ===
                String(req.headers.host ?? "").toLowerCase()
            );
          } catch {
            return false;
          }
        }),
    ),
  );
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  router.get(
    "/status",
    asyncRoute(async (_req, res) => {
      let databaseReady = false;
      let initialized = false;
      const db = getNetworkDb();
      if (db) {
        try {
          const admins = await db
            .select({ id: networkAccounts.id })
            .from(networkAccounts)
            .where(
              or(
                eq(networkAccounts.role, "admin"),
                eq(networkAccounts.role, "owner"),
              ),
            )
            .limit(1);
          databaseReady = true;
          initialized = admins.length > 0;
        } catch {
          databaseReady = false;
        }
      }
      res.json({
        databaseReady,
        initialized,
        mailReady: isMailReady(),
        captchaRequired: process.env.NODE_ENV === "production",
        captchaReady:
          process.env.NODE_ENV !== "production" || turnstileIsConfigured(),
        mediaReady: isMediaReady(),
        anonymousAvailable: false,
        version: NETWORK_VERSION,
      });
    }),
  );

  router.get(
    "/premium/plans",
    asyncRoute(async (_req, res) => {
      let checkoutAvailable = Boolean(getIyzicoConfig());
      if (checkoutAvailable) {
        try {
          await requireDb()
            .select({ id: networkPremiumPayments.id })
            .from(networkPremiumPayments)
            .limit(1);
        } catch {
          checkoutAvailable = false;
        }
      }
      res.json({ plans: PREMIUM_PLANS, checkoutAvailable });
    }),
  );

  router.get(
    "/notifications",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const rows = await db
        .select({
          id: networkNotifications.id,
          kind: networkNotifications.kind,
          entityId: networkNotifications.entityId,
          createdAt: networkNotifications.createdAt,
          readAt: networkNotifications.readAt,
          actorId: networkNotifications.actorId,
          actorName: networkAccounts.displayName,
        })
        .from(networkNotifications)
        .leftJoin(networkAccounts, eq(networkNotifications.actorId, networkAccounts.id))
        .where(eq(networkNotifications.accountId, auth.account.id))
        .orderBy(desc(networkNotifications.id))
        .limit(50);
      res.json({ notifications: rows.map((row) => ({
        ...row,
        createdAt: row.createdAt.toISOString(),
        readAt: row.readAt?.toISOString() ?? null,
      })) });
    }),
  );

  router.patch(
    "/notifications/read",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      await requireDb()
        .update(networkNotifications)
        .set({ readAt: new Date() })
        .where(and(
          eq(networkNotifications.accountId, auth.account.id),
          isNull(networkNotifications.readAt),
        ));
      res.json({ ok: true });
    }),
  );

  router.post(
    "/notifications/push-token",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(z.object({
        token: z.string().min(20).max(255).regex(/^(Expo|Exponent)PushToken\[[A-Za-z0-9_-]+\]$/),
        platform: z.enum(["ios", "android"]),
        soundEnabled: z.boolean().default(false),
        notificationPreferences: z.object({ enabled: z.record(z.string(), z.boolean()).default({}), sounds: z.record(z.string(), z.boolean()).default({}), quietStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable(), quietEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable() }).strict().optional(),
        quietStart: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
        quietEnd: z.string().regex(/^([01]\d|2[0-3]):[0-5]\d$/).nullable().optional(),
      }), req.body);
      const preferences = input.notificationPreferences ?? { enabled: {}, sounds: {}, quietStart: input.quietStart ?? null, quietEnd: input.quietEnd ?? null };
      await requireDb()
        .insert(networkPushTokens)
        .values({ accountId: auth.account.id, token: input.token, platform: input.platform, soundEnabled: input.soundEnabled, notificationPreferences: JSON.stringify(preferences), quietStart: preferences.quietStart, quietEnd: preferences.quietEnd })
        .onDuplicateKeyUpdate({
          set: { accountId: auth.account.id, platform: input.platform, soundEnabled: input.soundEnabled, notificationPreferences: JSON.stringify(preferences), quietStart: preferences.quietStart, quietEnd: preferences.quietEnd, updatedAt: new Date() },
        });
      res.json({ ok: true });
    }),
  );

  router.delete(
    "/notifications/push-token",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(z.object({ token: z.string().min(20).max(255) }), req.body);
      await requireDb()
        .delete(networkPushTokens)
        .where(and(
          eq(networkPushTokens.accountId, auth.account.id),
          eq(networkPushTokens.token, input.token),
        ));
      res.json({ ok: true });
    }),
  );

  router.get(
    "/clubs",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubs = await db.select().from(networkClubs).orderBy(desc(networkClubs.createdAt)).limit(100);
      if (!clubs.length) {
        res.json({ clubs: [] });
        return;
      }
      const clubIds = clubs.map((club) => club.id);
      const counts = await db
        .select({ clubId: networkClubMembers.clubId, count: sql<number>`count(*)` })
        .from(networkClubMembers)
        .where(inArray(networkClubMembers.clubId, clubIds))
        .groupBy(networkClubMembers.clubId);
      const mine = await db.select({ clubId: networkClubMembers.clubId, role: networkClubMembers.role })
        .from(networkClubMembers)
        .where(and(eq(networkClubMembers.accountId, auth.account.id), inArray(networkClubMembers.clubId, clubIds)));
      const countById = new Map(counts.map((row) => [row.clubId, Number(row.count)]));
      const membershipById = new Map(mine.map((row) => [row.clubId, row.role]));
      res.json({ clubs: clubs.map((club) => ({
        id: club.id,
        name: club.name,
        description: club.description,
        createdBy: club.createdBy,
        memberCount: countById.get(club.id) ?? 0,
        role: membershipById.get(club.id) ?? (isOwner(auth.account) || auth.account.role === "admin" ? "admin" : null),
        locked: Boolean(club.passwordHash),
      })) });
    }),
  );

  router.post(
    "/clubs",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      if (!tierHasAccess(await getPremiumTier(db, auth.account), "networker"))
        fail(403, "premium_club_required");
      const input = parse(z.object({
        name: z.string().trim().min(2).max(60),
        description: z.string().trim().max(500).default(""),
        password: passwordSchema.optional(),
      }), req.body);
      const passwordHash = input.password ? await hashPassword(input.password) : null;
      const clubId = await db.transaction(async (tx) => {
        const inserted = await tx.insert(networkClubs).values({
          name: input.name,
          description: input.description,
          passwordHash,
          createdBy: auth.account.id,
        });
        const id = insertedId(inserted);
        if (!id) fail(500, "club_creation_failed");
        await tx.insert(networkClubMembers).values({ clubId: id, accountId: auth.account.id, role: "owner" });
        await tx.insert(networkClubChannels).values([
          { clubId: id, name: "genel", kind: "text", position: 0 },
          { clubId: id, name: "sesli-sohbet", kind: "voice", position: 1 },
          { clubId: id, name: "goruntulu-sohbet", kind: "video", position: 2 },
        ]);
        return id;
      });
      res.status(201).json({ clubId });
    }),
  );

  router.post(
    "/clubs/:id/join",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const [club] = await db.select({ id: networkClubs.id, passwordHash: networkClubs.passwordHash }).from(networkClubs).where(eq(networkClubs.id, clubId)).limit(1);
      if (!club) fail(404, "club_not_found");
      if (isOwner(auth.account) || auth.account.role === "admin") {
        res.json({ joined: true });
        return;
      }
      if (!(await getClubMemberRole(db, clubId, auth.account.id))) {
        if (club.passwordHash) {
          const key = `${clubId}:${auth.account.id}`;
          const now = Date.now();
          let record = clubPasswordFailures.get(key);
          if (record && record.resetAt <= now) {
            clubPasswordFailures.delete(key);
            record = undefined;
          }
          if (record && record.resetAt > now && record.count >= 8) fail(429, "too_many_attempts");
          const input = parse(z.object({ password: z.string().min(1).max(256) }).strict(), req.body ?? {});
          if (!(await verifyPassword(input.password, club.passwordHash))) {
            if (!record && clubPasswordFailures.size >= 20_000) {
              for (const [failureKey, failure] of clubPasswordFailures) {
                if (failure.resetAt <= now) clubPasswordFailures.delete(failureKey);
              }
              const oldest = clubPasswordFailures.keys().next();
              if (clubPasswordFailures.size >= 20_000 && !oldest.done) {
                clubPasswordFailures.delete(oldest.value);
              }
            }
            clubPasswordFailures.set(key, { count: record && record.resetAt > now ? record.count + 1 : 1, resetAt: record && record.resetAt > now ? record.resetAt : now + 600_000 });
            fail(403, "wrong_password");
          }
          clubPasswordFailures.delete(key);
        }
        try {
          await db.insert(networkClubMembers).values({ clubId, accountId: auth.account.id, role: "member" });
        } catch (error) {
          if (!isDuplicateError(error)) throw error;
        }
      }
      res.json({ joined: true });
    }),
  );

  router.get(
    "/clubs/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const clubs = await db.select().from(networkClubs).where(eq(networkClubs.id, clubId)).limit(1);
      if (!clubs[0]) fail(404, "club_not_found");
      const role = await getClubRole(db, clubId, auth.account);
      const isStaff = isOwner(auth.account) || auth.account.role === "admin";
      const hasAccess = Boolean(role) || isStaff || !clubs[0].passwordHash;
      const [allChannels, members, clubMembers] = await Promise.all([
        hasAccess ? db.select().from(networkClubChannels).where(eq(networkClubChannels.clubId, clubId)).orderBy(networkClubChannels.position) : Promise.resolve([]),
        db.select({ id: networkClubMembers.id }).from(networkClubMembers).where(eq(networkClubMembers.clubId, clubId)),
        hasAccess ? db.select({ accountId: networkClubMembers.accountId, displayName: networkAccounts.displayName, role: networkClubMembers.role, joinedAt: networkClubMembers.joinedAt })
          .from(networkClubMembers).innerJoin(networkAccounts, eq(networkClubMembers.accountId, networkAccounts.id))
          .where(eq(networkClubMembers.clubId, clubId)).orderBy(networkClubMembers.joinedAt) : Promise.resolve([]),
      ]);
      const channelRank = role === "owner" || isStaff ? 2 : role === "moderator" ? 1 : 0;
      const channels = allChannels.filter((channel) =>
        channelRank >= (channel.accessRole === "owner" ? 2 : channel.accessRole === "moderator" ? 1 : 0),
      );
      const { passwordHash, ...publicClub } = clubs[0];
      res.json({ club: { ...publicClub, locked: Boolean(passwordHash), memberCount: members.length }, channels, members: clubMembers, role: role ?? (isStaff ? "admin" : null) });
    }),
  );

  router.patch(
    "/clubs/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const [club] = await db.select().from(networkClubs).where(eq(networkClubs.id, clubId)).limit(1);
      if (!club) fail(404, "club_not_found");
      if (club.createdBy !== auth.account.id && !isOwner(auth.account) && auth.account.role !== "admin") fail(403, "club_owner_required");
      const input = parse(z.object({ name: z.string().trim().min(2).max(60), description: z.string().trim().max(500), password: z.union([z.literal(""), passwordSchema]).optional() }).strict(), req.body);
      const update: { name: string; description: string; passwordHash?: string | null } = { name: input.name, description: input.description };
      if (input.password !== undefined) update.passwordHash = input.password ? await hashPassword(input.password) : null;
      await db.update(networkClubs).set(update).where(eq(networkClubs.id, clubId));
      res.json({ updated: true });
    }),
  );

  router.delete(
    "/clubs/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const [club] = await db.select().from(networkClubs).where(eq(networkClubs.id, clubId)).limit(1);
      if (!club) fail(404, "club_not_found");
      if (club.createdBy !== auth.account.id && !isOwner(auth.account) && auth.account.role !== "admin") fail(403, "club_owner_required");
      await db.delete(networkClubs).where(eq(networkClubs.id, clubId));
      res.json({ deleted: true });
    }),
  );

  router.delete(
    "/clubs/:id/channels/:channelId",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const channelId = getId(req.params.channelId);
      const role = isOwner(auth.account) || auth.account.role === "admin"
        ? { role: "owner" as const }
        : { role: await getClubMemberRole(db, clubId, auth.account.id) };
      if (!role.role) fail(403, "club_membership_required");
      if (role.role !== "owner" && role.role !== "moderator") fail(403, "club_moderator_required");
      const [channel] = await db.select({ id: networkClubChannels.id }).from(networkClubChannels)
        .where(and(eq(networkClubChannels.id, channelId), eq(networkClubChannels.clubId, clubId))).limit(1);
      if (!channel) fail(404, "club_channel_not_found");
      await db.delete(networkClubChannels).where(eq(networkClubChannels.id, channelId));
      res.json({ deleted: true });
    }),
  );

  router.delete(
    "/clubs/:id/members/:accountId",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const accountId = getId(req.params.accountId);
      const role = isOwner(auth.account) || auth.account.role === "admin"
        ? { role: "owner" as const }
        : { role: await getClubMemberRole(db, clubId, auth.account.id) };
      if (!role.role) fail(403, "club_membership_required");
      if (role.role !== "owner" && role.role !== "moderator") fail(403, "club_moderator_required");
      const [target] = await db.select({ role: networkClubMembers.role }).from(networkClubMembers)
        .where(and(eq(networkClubMembers.clubId, clubId), eq(networkClubMembers.accountId, accountId))).limit(1);
      if (!target) fail(404, "club_member_not_found");
      if (target.role === "owner") fail(403, "cannot_remove_club_owner");
      if (target.role === "moderator" && role.role !== "owner" && !isOwner(auth.account) && auth.account.role !== "admin") fail(403, "club_owner_required");
      await db.delete(networkClubMembers).where(and(eq(networkClubMembers.clubId, clubId), eq(networkClubMembers.accountId, accountId)));
      res.json({ removed: true });
    }),
  );

  router.patch(
    "/clubs/:id/members/:accountId/role",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const accountId = getId(req.params.accountId);
      const clubRole = isOwner(auth.account) || auth.account.role === "admin"
        ? { role: "owner" as const }
        : { role: await getClubMemberRole(db, clubId, auth.account.id) };
      if (!clubRole.role) fail(403, "club_membership_required");
      if (clubRole.role !== "owner") fail(403, "club_owner_required");
      const input = parse(z.object({ role: z.enum(["member", "moderator"]) }).strict(), req.body);
      const [target] = await db.select({ role: networkClubMembers.role }).from(networkClubMembers)
        .where(and(eq(networkClubMembers.clubId, clubId), eq(networkClubMembers.accountId, accountId))).limit(1);
      if (!target) fail(404, "club_member_not_found");
      if (target.role === "owner") fail(403, "cannot_change_club_owner");
      await db.update(networkClubMembers).set({ role: input.role })
        .where(and(eq(networkClubMembers.clubId, clubId), eq(networkClubMembers.accountId, accountId)));
      res.json({ updated: true });
    }),
  );

  router.post(
    "/clubs/:id/channels",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const role = await getClubRole(db, clubId, auth.account);
      if (role !== "owner" && role !== "moderator") fail(403, "club_moderator_required");
      const input = parse(z.object({ name: z.string().trim().min(1).max(48), kind: z.enum(["text", "voice", "video"]), category: z.string().trim().min(1).max(48).default("Genel"), accessRole: z.enum(["member", "moderator", "owner"]).default("member") }), req.body);
      if (role === "moderator" && input.accessRole === "owner" && !isOwner(auth.account) && auth.account.role !== "admin") fail(403, "club_owner_required");
      const order = await db.select({ count: sql<number>`count(*)` }).from(networkClubChannels).where(eq(networkClubChannels.clubId, clubId));
      const inserted = await db.insert(networkClubChannels).values({ clubId, name: input.name, kind: input.kind, category: input.category, accessRole: input.accessRole, position: Number(order[0]?.count ?? 0) });
      res.status(201).json({ channelId: insertedId(inserted) });
    }),
  );

  router.patch(
    "/clubs/:id/channels/:channelId",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const clubId = userIdFromParams(req);
      const channelId = getId(req.params.channelId);
      const role = await getClubRole(db, clubId, auth.account);
      if (role !== "owner" && role !== "moderator") fail(403, "club_moderator_required");
      const [channel] = await db.select().from(networkClubChannels)
        .where(and(eq(networkClubChannels.id, channelId), eq(networkClubChannels.clubId, clubId))).limit(1);
      if (!channel) fail(404, "club_channel_not_found");
      const input = parse(z.object({ name: z.string().trim().min(1).max(48), category: z.string().trim().min(1).max(48), accessRole: z.enum(["member", "moderator", "owner"]) }).strict(), req.body);
      if (role === "moderator" && input.accessRole === "owner") fail(403, "club_owner_required");
      await db.update(networkClubChannels).set(input).where(eq(networkClubChannels.id, channelId));
      res.json({ updated: true });
    }),
  );

  router.get(
    "/club-channels/:id/messages",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const channelId = userIdFromParams(req);
      const channels = await db.select().from(networkClubChannels).where(eq(networkClubChannels.id, channelId)).limit(1);
      const channel = channels[0];
      if (!channel) fail(404, "club_channel_not_found");
      await assertClubVisible(db, channel.clubId, auth.account);
      const memberRole = await getClubRole(db, channel.clubId, auth.account);
      if (!memberRole) fail(403, "club_membership_required");
      const rank = memberRole === "owner" ? 2 : memberRole === "moderator" ? 1 : 0;
      if (rank < (channel.accessRole === "owner" ? 2 : channel.accessRole === "moderator" ? 1 : 0)) fail(403, "club_channel_access_denied");
      if (channel.kind !== "text") fail(400, "not_text_channel");
      const after = parse(z.coerce.number().int().nonnegative().default(0), req.query.after);
      const rows = await db
        .select({ id: networkClubMessages.id, senderId: networkClubMessages.senderId, senderName: networkAccounts.displayName, body: networkClubMessages.body, isPinned: networkClubMessages.isPinned, createdAt: networkClubMessages.createdAt })
        .from(networkClubMessages)
        .innerJoin(networkAccounts, eq(networkClubMessages.senderId, networkAccounts.id))
        .where(and(eq(networkClubMessages.channelId, channelId), gt(networkClubMessages.id, after)))
        .orderBy(networkClubMessages.id)
        .limit(100);
      res.json({ messages: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
    }),
  );

  router.post(
    "/club-channels/:id/messages",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const channelId = userIdFromParams(req);
      const channels = await db.select().from(networkClubChannels).where(eq(networkClubChannels.id, channelId)).limit(1);
      const channel = channels[0];
      if (!channel) fail(404, "club_channel_not_found");
      await assertClubVisible(db, channel.clubId, auth.account);
      const memberRole = await getClubRole(db, channel.clubId, auth.account);
      if (!memberRole) fail(403, "club_membership_required");
      const rank = memberRole === "owner" ? 2 : memberRole === "moderator" ? 1 : 0;
      if (rank < (channel.accessRole === "owner" ? 2 : channel.accessRole === "moderator" ? 1 : 0)) fail(403, "club_channel_access_denied");
      if (channel.kind !== "text") fail(400, "not_text_channel");
      const input = parse(z.object({ body: z.string().trim().min(1).max(2000) }), req.body);
      const inserted = await db.insert(networkClubMessages).values({ channelId, senderId: auth.account.id, body: input.body });
      res.status(201).json({ message: { id: insertedId(inserted), senderId: auth.account.id, senderName: auth.account.displayName, body: input.body, createdAt: new Date().toISOString() } });
    }),
  );

  router.delete(
    "/club-channels/:channelId/messages/:messageId",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const channelId = getId(req.params.channelId);
      const messageId = getId(req.params.messageId);
      const rows = await db
        .select({ message: networkClubMessages, clubId: networkClubChannels.clubId })
        .from(networkClubMessages)
        .innerJoin(networkClubChannels, eq(networkClubMessages.channelId, networkClubChannels.id))
        .where(and(eq(networkClubMessages.id, messageId), eq(networkClubMessages.channelId, channelId)))
        .limit(1);
      const row = rows[0];
      if (!row) fail(404, "club_message_not_found");
      const role = await getClubRole(db, row.clubId, auth.account);
      const canManageClub = role === "owner" || role === "moderator";
      const memberRank = role === "owner" ? 2 : role === "moderator" ? 1 : 0;
      const [channel] = await db.select({ accessRole: networkClubChannels.accessRole }).from(networkClubChannels)
        .where(eq(networkClubChannels.id, channelId)).limit(1);
      if (!channel || memberRank < (channel.accessRole === "owner" ? 2 : channel.accessRole === "moderator" ? 1 : 0)) fail(403, "club_channel_access_denied");
      if (row.message.senderId !== auth.account.id && !canManageClub) fail(403, "editor_required");
      await db.delete(networkClubMessages).where(eq(networkClubMessages.id, messageId));
      res.json({ deleted: true });
    }),
  );

  router.patch(
    "/club-channels/:channelId/messages/:messageId/pin",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const channelId = getId(req.params.channelId);
      const messageId = getId(req.params.messageId);
      const input = parse(z.object({ pinned: z.boolean() }).strict(), req.body);
      const rows = await db.select({ messageId: networkClubMessages.id, clubId: networkClubChannels.clubId })
        .from(networkClubMessages).innerJoin(networkClubChannels, eq(networkClubMessages.channelId, networkClubChannels.id))
        .where(and(eq(networkClubMessages.id, messageId), eq(networkClubMessages.channelId, channelId))).limit(1);
      const message = rows[0];
      if (!message) fail(404, "club_message_not_found");
      const role = await getClubRole(db, message.clubId, auth.account);
      if (role !== "owner" && role !== "moderator") fail(403, "club_moderator_required");
      await db.update(networkClubMessages).set({ isPinned: input.pinned }).where(eq(networkClubMessages.id, messageId));
      res.json({ updated: true });
    }),
  );

  router.post(
    "/premium/checkout",
    authRateLimit,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const config = getIyzicoConfig();
      if (!config) fail(503, "premium_payment_not_configured");
      if (!auth.account.email || !auth.account.emailVerified)
        fail(403, "verified_email_required");
      if (await getPremiumTier(requireDb(), auth.account))
        fail(409, "premium_already_active");
      const input = parse(
        z.object({
          tier: z.enum(["netter", "networker", "netrunner"]),
          period: z.enum(["monthly", "yearly"]),
          name: z.string().trim().min(2).max(64),
          surname: z.string().trim().min(2).max(64),
          gsmNumber: z
            .string()
            .trim()
            .regex(/^\+?[0-9 ()-]{10,20}$/),
          address: z.string().trim().min(8).max(300),
          city: z.string().trim().min(2).max(64),
          zipCode: z.string().trim().min(3).max(16),
        }),
        req.body,
      );
      const pricingPlanRef = config.plans[input.tier][input.period];
      let iyzicoPlan: {
        price?: number | string;
        currencyCode?: string;
        paymentInterval?: string;
        paymentIntervalCount?: number;
      };
      try {
        const planResponse = await iyzicoRequest<{
          status?: string;
          data?: typeof iyzicoPlan;
        }>(
          config,
          "GET",
          `/v2/subscription/pricing-plans/${encodeURIComponent(pricingPlanRef)}`,
        );
        iyzicoPlan = planResponse.data ?? {};
      } catch {
        fail(503, "premium_plan_not_found");
      }
      const expectedInterval = input.period === "yearly" ? "YEARLY" : "MONTHLY";
      if (
        Number(iyzicoPlan.price) !==
          getPremiumPrice(input.tier, input.period) ||
        iyzicoPlan.currencyCode !== "TRY" ||
        iyzicoPlan.paymentInterval !== expectedInterval ||
        (iyzicoPlan.paymentIntervalCount != null &&
          iyzicoPlan.paymentIntervalCount !== 1)
      )
        fail(503, "premium_plan_amount_mismatch");
      const db = requireDb();
      await db
        .update(networkPremiumPayments)
        .set({ status: "failed" })
        .where(
          and(
            eq(networkPremiumPayments.accountId, auth.account.id),
            eq(networkPremiumPayments.status, "pending"),
            lt(
              networkPremiumPayments.createdAt,
              new Date(Date.now() - 30 * 60 * 1_000),
            ),
          ),
        );
      const [pendingCheckout] = await db
        .select({ id: networkPremiumPayments.id })
        .from(networkPremiumPayments)
        .where(
          and(
            eq(networkPremiumPayments.accountId, auth.account.id),
            eq(networkPremiumPayments.status, "pending"),
            gt(
              networkPremiumPayments.createdAt,
              new Date(Date.now() - 30 * 60 * 1_000),
            ),
          ),
        )
        .limit(1);
      if (pendingCheckout) fail(409, "premium_checkout_already_pending");
      const checkoutId = randomOpaqueToken();
      const conversationId = checkoutId;
      const callbackUrl = `${config.publicUrl}/api/network/premium/checkout/callback/${encodeURIComponent(checkoutId)}`;
      const [insertResult] = await db.insert(networkPremiumPayments).values({
        accountId: auth.account.id,
        checkoutId,
        tier: input.tier,
        period: input.period,
        status: "pending",
      });
      const paymentId = insertedId([insertResult]);
      if (!paymentId) fail(503, "premium_checkout_unavailable");
      try {
        const response = await iyzicoRequest<{
          status?: string;
          token?: string;
          checkoutFormContent?: string;
        }>(config, "POST", "/v2/subscription/checkoutform/initialize", {
          locale: "tr",
          callbackUrl,
          conversationId,
          pricingPlanReferenceCode: pricingPlanRef,
          subscriptionInitialStatus: "ACTIVE",
          customer: {
            name: input.name,
            surname: input.surname,
            email: auth.account.email,
            gsmNumber: input.gsmNumber,
            billingAddress: {
              address: input.address,
              zipCode: input.zipCode,
              contactName: `${input.name} ${input.surname}`,
              city: input.city,
              country: "Turkey",
            },
          },
        });
        if (!response.token || !response.checkoutFormContent)
          throw new Error("iyzico_checkout_response_incomplete");
        await db
          .update(networkPremiumPayments)
          .set({
            checkoutToken: response.token,
            checkoutFormContent: response.checkoutFormContent,
          })
          .where(eq(networkPremiumPayments.id, paymentId));
        res.json({
          checkoutUrl: `${config.publicUrl}/api/network/premium/checkout/${encodeURIComponent(checkoutId)}`,
        });
      } catch {
        await db
          .update(networkPremiumPayments)
          .set({ status: "failed" })
          .where(eq(networkPremiumPayments.id, paymentId));
        fail(502, "iyzico_checkout_initialization_failed");
      }
    }),
  );

  router.get(
    "/premium/checkout/:checkoutId",
    asyncRoute(async (req, res) => {
      const checkoutId = String(req.params.checkoutId ?? "");
      const [checkout] = await requireDb()
        .select({
          form: networkPremiumPayments.checkoutFormContent,
          status: networkPremiumPayments.status,
          createdAt: networkPremiumPayments.createdAt,
        })
        .from(networkPremiumPayments)
        .where(eq(networkPremiumPayments.checkoutId, checkoutId))
        .limit(1);
      if (!checkout || checkout.status !== "pending" || !checkout.form)
        fail(404, "premium_checkout_not_found");
      if (Date.now() - checkout.createdAt.getTime() > 30 * 60 * 1_000)
        fail(410, "premium_checkout_expired");
      const form = checkout.form.trim().startsWith("<")
        ? checkout.form
        : Buffer.from(checkout.form, "base64").toString("utf8");
      res.setHeader("Cache-Control", "no-store");
      res.setHeader("Referrer-Policy", "no-referrer");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.type("html").send(form);
    }),
  );

  router.post(
    "/premium/checkout/callback/:checkoutId",
    asyncRoute(async (req, res) => {
      const checkoutId = String(req.params.checkoutId ?? "");
      const token = typeof req.body?.token === "string" ? req.body.token : "";
      const db = requireDb();
      const [checkout] = await db
        .select()
        .from(networkPremiumPayments)
        .where(eq(networkPremiumPayments.checkoutId, checkoutId))
        .limit(1);
      const config = getIyzicoConfig();
      if (!checkout || !token || token !== checkout.checkoutToken || !config)
        fail(400, "invalid_premium_checkout_callback");
      if (checkout.status === "active") {
        res
          .status(200)
          .type("html")
          .send(
            "<!doctype html><meta charset=utf-8><title>NETWORK Premium</title><p>Ödeme başarılı. Premium üyeliğin hesabına tanımlandı. Uygulamaya geri dönebilirsin.</p>",
          );
        return;
      }
      if (checkout.status !== "pending") fail(409, "premium_checkout_closed");
      const result = await iyzicoRequest<{
        status?: string;
        data?: Record<string, unknown>;
      }>(
        config,
        "GET",
        `/v2/subscription/checkoutform/${encodeURIComponent(token)}`,
      );
      const data = result.data ?? {};
      const ref =
        typeof data.subscriptionReferenceCode === "string"
          ? data.subscriptionReferenceCode
          : typeof data.referenceCode === "string"
            ? data.referenceCode
            : "";
      const planRef = config.plans[checkout.tier][checkout.period];
      if (
        data.subscriptionStatus !== "ACTIVE" ||
        data.pricingPlanReferenceCode !== planRef ||
        !ref
      ) {
        await db
          .update(networkPremiumPayments)
          .set({ status: "failed" })
          .where(eq(networkPremiumPayments.id, checkout.id));
        res
          .status(200)
          .type("html")
          .send(
            "<!doctype html><meta charset=utf-8><title>Ödeme</title><p>Ödeme tamamlanmadı. Bu pencereyi kapatabilirsiniz.</p>",
          );
        return;
      }
      const expiresAt = premiumExpiry(data.endDate, checkout.period);
      await db.transaction(async (tx) => {
        await tx
          .update(networkPremiumPayments)
          .set({
            status: "active",
            subscriptionReferenceCode: ref,
            expiresAt,
          })
          .where(eq(networkPremiumPayments.id, checkout.id));
        const [existingEntitlement] = await tx
          .select({ source: networkEntitlements.source })
          .from(networkEntitlements)
          .where(
            and(
              eq(networkEntitlements.accountId, checkout.accountId),
              eq(networkEntitlements.kind, "premium"),
            ),
          )
          .limit(1);
        if (!existingEntitlement || existingEntitlement.source === "purchase") {
          await tx
            .insert(networkEntitlements)
            .values({
              accountId: checkout.accountId,
              kind: "premium",
              tier: checkout.tier,
              source: "purchase",
              expiresAt,
            })
            .onDuplicateKeyUpdate({
              set: {
                tier: checkout.tier,
                source: "purchase",
                expiresAt,
              },
            });
        }
      });
      res
        .status(200)
        .type("html")
        .send(
          "<!doctype html><meta charset=utf-8><title>NETWORK Premium</title><p>Ödeme başarılı. Premium üyeliğin hesabına tanımlandı. Uygulamaya geri dönebilirsin.</p>",
        );
    }),
  );

  router.get(
    "/premium/me",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const [payment] = await requireDb()
        .select({
          tier: networkPremiumPayments.tier,
          period: networkPremiumPayments.period,
          status: networkPremiumPayments.status,
          expiresAt: networkPremiumPayments.expiresAt,
        })
        .from(networkPremiumPayments)
        .where(eq(networkPremiumPayments.accountId, auth.account.id))
        .orderBy(desc(networkPremiumPayments.createdAt))
        .limit(1);
      res.json({ payment: payment ?? null });
    }),
  );

  router.post(
    "/premium/cancel",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const [payment] = await db
        .select()
        .from(networkPremiumPayments)
        .where(
          and(
            eq(networkPremiumPayments.accountId, auth.account.id),
            eq(networkPremiumPayments.status, "active"),
          ),
        )
        .orderBy(desc(networkPremiumPayments.createdAt))
        .limit(1);
      if (!payment?.subscriptionReferenceCode)
        fail(404, "active_purchase_not_found");
      const config = getIyzicoConfig();
      if (!config) fail(503, "premium_payment_not_configured");
      await iyzicoRequest(
        config,
        "POST",
        `/v2/subscription/subscriptions/${encodeURIComponent(payment.subscriptionReferenceCode)}/cancel`,
        {
          subscriptionReferenceCode: payment.subscriptionReferenceCode,
        },
      );
      await db
        .update(networkPremiumPayments)
        .set({ status: "canceled" })
        .where(eq(networkPremiumPayments.id, payment.id));
      res.json({
        canceled: true,
        expiresAt: payment.expiresAt?.toISOString() ?? null,
      });
    }),
  );

  router.post(
    "/premium/iyzico/webhook",
    asyncRoute(async (req, res) => {
      const config = getIyzicoConfig();
      if (!config) fail(503, "premium_payment_not_configured");
      const event = req.body as Record<string, unknown>;
      const signature = req.header("X-IYZ-SIGNATURE-V3");
      if (!verifyIyzicoSubscriptionWebhook(config, event, signature))
        fail(401, "invalid_iyzico_signature");
      const ref = String(event.subscriptionReferenceCode);
      const eventType = String(event.iyziEventType);
      if (
        eventType !== "subscription.order.success" &&
        eventType !== "subscription.order.failure"
      ) {
        res.json({ received: true });
        return;
      }
      const db = requireDb();
      const [payment] = await db
        .select()
        .from(networkPremiumPayments)
        .where(eq(networkPremiumPayments.subscriptionReferenceCode, ref))
        .limit(1);
      if (!payment) {
        res.json({ received: true });
        return;
      }
      const eventAt = String(event.iyziEventTime ?? "0");
      if (Number(eventAt) <= Number(payment.lastWebhookAt ?? 0)) {
        res.json({ received: true });
        return;
      }
      if (eventType === "subscription.order.success") {
        const detail = await iyzicoRequest<{
          status?: string;
          data?: Record<string, unknown>;
        }>(
          config,
          "GET",
          `/v2/subscription/subscriptions/${encodeURIComponent(ref)}`,
        );
        const detailData = detail.data ?? {};
        const expiresAt = premiumExpiry(detailData.endDate, payment.period);
        await db
          .update(networkPremiumPayments)
          .set({
            status: "active",
            lastWebhookAt: eventAt,
            expiresAt,
          })
          .where(eq(networkPremiumPayments.id, payment.id));
        await db
          .update(networkEntitlements)
          .set({ expiresAt })
          .where(
            and(
              eq(networkEntitlements.accountId, payment.accountId),
              eq(networkEntitlements.kind, "premium"),
              eq(networkEntitlements.source, "purchase"),
            ),
          );
      } else {
        await db
          .update(networkPremiumPayments)
          .set({ status: "unpaid", lastWebhookAt: eventAt })
          .where(eq(networkPremiumPayments.id, payment.id));
      }
      res.json({ received: true });
    }),
  );

  router.put(
    "/admin/premium/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      if (!isOwner(auth.account)) fail(403, "owner_required");
      const input = parse(
        z.object({
          tier: z.enum(["netter", "networker", "netrunner"]),
          days: z.number().int().min(1).max(3_650).optional(),
        }),
        req.body,
      );
      const accountId = userIdFromParams(req);
      const db = requireDb();
      const [target] = await db
        .select({ id: networkAccounts.id })
        .from(networkAccounts)
        .where(eq(networkAccounts.id, accountId))
        .limit(1);
      if (!target) fail(404, "account_not_found");
      const expiresAt = input.days
        ? new Date(Date.now() + input.days * 24 * 60 * 60 * 1_000)
        : null;
      await db
        .insert(networkEntitlements)
        .values({
          accountId,
          kind: "premium",
          tier: input.tier,
          source: "admin",
          expiresAt,
        })
        .onDuplicateKeyUpdate({
          set: { tier: input.tier, source: "admin", expiresAt },
        });
      res.json({
        accountId,
        tier: input.tier,
        expiresAt: expiresAt?.toISOString() ?? null,
      });
    }),
  );

  router.delete(
    "/admin/premium/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      if (!isOwner(auth.account)) fail(403, "owner_required");
      const accountId = userIdFromParams(req);
      const db = requireDb();
      await db
        .delete(networkEntitlements)
        .where(
          and(
            eq(networkEntitlements.accountId, accountId),
            eq(networkEntitlements.kind, "premium"),
          ),
        );
      res.json({ message: "premium_removed" });
    }),
  );

  router.post(
    "/setup",
    authRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(setupBody, req.body);
      const config = getNetworkConfig();
      if (!config || !isMailReady()) fail(503, "mail_not_ready");
      if (
        !config.setupKey ||
        !constantTimeEqual(input.setupKey, config.setupKey)
      )
        fail(403, "setup_not_authorized");
      const db = requireDb();
      const email = normalizeEmail(input.email);
      const passwordHash = await hashPassword(input.password);
      const token = randomEmailVerificationCode();
      let accountId = 0;
      await db.transaction(async (tx) => {
        await tx
          .insert(networkBootstrap)
          .values({ id: 1 })
          .onDuplicateKeyUpdate({ set: { id: 1 } });
        const bootstrap = await tx
          .select()
          .from(networkBootstrap)
          .where(eq(networkBootstrap.id, 1))
          .limit(1);
        const admins = await tx
          .select({ id: networkAccounts.id })
          .from(networkAccounts)
          .where(
            or(
              eq(networkAccounts.role, "admin"),
              eq(networkAccounts.role, "owner"),
            ),
          )
          .limit(1);
        if (bootstrap[0]?.initializedAt || admins.length > 0)
          fail(409, "already_initialized");
        const inserted = await tx.insert(networkAccounts).values({
          email,
          passwordHash,
          displayName: input.displayName,
          role: "admin",
          emailVerified: false,
        });
        accountId = insertedId(inserted);
        if (!accountId) fail(500, "account_creation_failed");
        await tx
          .update(networkBootstrap)
          .set({ adminId: accountId, initializedAt: new Date() })
          .where(eq(networkBootstrap.id, 1));
        await tx.insert(networkEmailTokens).values({
          accountId,
          kind: "verify",
          tokenHash: hashEmailVerificationCode(accountId, token),
          expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
        });
      });
      try {
        await sendVerificationEmail(email, token);
      } catch {
        fail(502, "verification_delivery_failed");
      }
      res.status(201).json({
        message: "Admin created. Check your email to verify the account.",
      });
    }),
  );

  router.post(
    "/register",
    authRateLimit,
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(registerBody, req.body);
      const captcha = await verifyTurnstile(input.captchaToken);
      if (captcha === "failed") fail(403, "captcha_failed");
      if (captcha === "unavailable") fail(503, "captcha_unavailable");
      if (!isMailReady()) fail(503, "mail_not_ready");
      const db = requireDb();
      const email = normalizeEmail(input.email);
      const passwordHash = await hashPassword(input.password);
      const token = randomEmailVerificationCode();
      try {
        await db.transaction(async (tx) => {
          if (input.inviteToken) {
            const consumedInvite = await tx
              .update(networkInvites)
              .set({ usedAt: new Date() })
              .where(
                and(
                  eq(
                    networkInvites.tokenHash,
                    hashOpaqueToken(input.inviteToken),
                  ),
                  isNull(networkInvites.usedAt),
                  gt(networkInvites.expiresAt, new Date()),
                ),
              );
            if (affectedRows(consumedInvite) !== 1) fail(400, "invalid_invite");
          }
          const existing = await tx
            .select({ id: networkAccounts.id })
            .from(networkAccounts)
            .where(eq(networkAccounts.email, email))
            .limit(1);
          if (existing.length) fail(409, "email_already_registered");
          const inserted = await tx.insert(networkAccounts).values({
            email,
            passwordHash,
            displayName: input.displayName,
            role: "member",
            emailVerified: false,
          });
          const accountId = insertedId(inserted);
          if (!accountId) fail(500, "account_creation_failed");
          await tx.insert(networkEmailTokens).values({
            accountId,
            kind: "verify",
            tokenHash: hashEmailVerificationCode(accountId, token),
            expiresAt: new Date(Date.now() + EMAIL_VERIFY_TTL_MS),
          });
        });
      } catch (error) {
        if (error instanceof HttpError) throw error;
        if (isDuplicateError(error)) fail(409, "email_already_registered");
        throw error;
      }
      try {
        await sendVerificationEmail(email, token);
      } catch {
        fail(502, "verification_delivery_failed");
      }
      res.status(201).json({ message: GENERIC_REGISTRATION_MESSAGE });
    }),
  );

  router.post(
    "/login",
    authRateLimit,
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(loginBody, req.body);
      const db = requireDb();
      const email = normalizeEmail(input.email);
      const identifier = input.email.trim();
      const loginPredicate =
        identifier.toLowerCase() === "docka"
          ? and(
              eq(networkAccounts.username, "Docka"),
              eq(networkAccounts.role, "owner"),
            )
          : or(
              eq(networkAccounts.email, email),
              eq(networkAccounts.username, identifier.toLowerCase()),
            );
      const rows = await db
        .select()
        .from(networkAccounts)
        .where(loginPredicate)
        .limit(1);
      const account = rows[0];
      const validPassword = await verifyPassword(
        input.password,
        account?.passwordHash ?? DUMMY_PASSWORD_HASH,
      );
      if (!account || !validPassword) fail(401, "invalid_credentials");
      if (
        account.role === "moderator" &&
        !(await getModeratorRecord(db, account.id))
      ) {
        fail(401, "invalid_credentials");
      }
      if (account.disabled) fail(403, "account_disabled");
      if (!isActiveAccount(account)) fail(403, "email_not_verified");
      const token = await createSession(db, account.id);
      const user = await toNetworkUser(db, account, account.id);
      if (isBrowserRequest(req)) {
        // Web: belirteç yanıt gövdesine KONMAZ; HttpOnly çerez + CSRF çerezi verilir.
        const csrfToken = createCsrfToken(token);
        setWebSessionCookies(req, res, { sessionToken: token, csrfToken }, SESSION_TTL_MS);
        // CSRF belirteci gövdede de döner: çerez okunamazsa (katı gizlilik
        // ayarları) istemci bunu başlıkta kullanabilir. Oturum belirteci
        // gövdede ASLA dönmez.
        res.json({ user, csrfToken });
        return;
      }
      res.json({ token, user });
    }),
  );

  router.get(
    "/me",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      res.json({
        user: await toNetworkUser(db, auth.account, auth.account.id),
      });
    }),
  );

  router.post(
    "/logout",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      await db
        .update(networkSessions)
        .set({ revokedAt: new Date() })
        .where(eq(networkSessions.id, auth.session.id));
      clearWebSessionCookies(req, res);
      res.json({ message: "Logged out" });
    }),
  );

  router.post(
    "/email/resend",
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(emailBody, req.body);
      const response = { message: GENERIC_RECOVERY_MESSAGE };
      if (!isMailReady()) {
        res.json(response);
        return;
      }
      const db = requireDb();
      const email = normalizeEmail(input.email);
      const rows = await db
        .select()
        .from(networkAccounts)
        .where(eq(networkAccounts.email, email))
        .limit(1);
      const account = rows[0];
      if (account && !account.emailVerified && !account.disabled) {
        try {
          const token = await createEmailToken(
            db,
            account.id,
            "verify",
            EMAIL_VERIFY_TTL_MS,
          );
          await sendVerificationEmail(email, token);
        } catch {
          // Keep the same generic response and do not disclose delivery/token state.
        }
      }
      res.json(response);
    }),
  );

  router.post(
    "/email/verify",
    authRateLimit,
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(verificationBody, req.body);
      const db = requireDb();
      const normalizedEmail = normalizeEmail(input.email);
      const accounts = await db
        .select({ id: networkAccounts.id })
        .from(networkAccounts)
        .where(eq(networkAccounts.email, normalizedEmail))
        .limit(1);
      const account = accounts[0];
      if (!account) fail(400, "invalid_token");
      const rows = await db
        .select()
        .from(networkEmailTokens)
        .where(
          and(
            eq(
              networkEmailTokens.tokenHash,
              hashEmailVerificationCode(account.id, input.code),
            ),
            eq(networkEmailTokens.accountId, account.id),
            eq(networkEmailTokens.kind, "verify"),
          ),
        )
        .limit(1);
      const emailToken = rows[0];
      if (!emailToken || emailToken.usedAt || isExpired(emailToken.expiresAt))
        fail(400, "invalid_token");
      await db.transaction(async (tx) => {
        const consumed = await tx
          .update(networkEmailTokens)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(networkEmailTokens.id, emailToken.id),
              isNull(networkEmailTokens.usedAt),
              gt(networkEmailTokens.expiresAt, new Date()),
            ),
          );
        if (affectedRows(consumed) !== 1) fail(400, "invalid_token");
        await tx
          .update(networkAccounts)
          .set({ emailVerified: true })
          .where(eq(networkAccounts.id, emailToken.accountId));
      });
      res.json({ message: "E-posta doğrulandı. Şimdi giriş yapabilirsin." });
    }),
  );

  router.post(
    "/password/forgot",
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(emailBody, req.body);
      const response = { message: GENERIC_RECOVERY_MESSAGE };
      if (!isMailReady()) {
        res.json(response);
        return;
      }
      const db = requireDb();
      const email = normalizeEmail(input.email);
      const rows = await db
        .select()
        .from(networkAccounts)
        .where(eq(networkAccounts.email, email))
        .limit(1);
      const account = rows[0];
      if (account && !account.disabled) {
        try {
          const token = await createEmailToken(
            db,
            account.id,
            "reset",
            60 * 60 * 1000,
          );
          await sendPasswordResetEmail(email, token);
        } catch {
          // Deliberately preserve the generic response.
        }
      }
      res.json(response);
    }),
  );

  router.post(
    "/password/reset",
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const input = parse(resetBody, req.body);
      const db = requireDb();
      const rows = await db
        .select()
        .from(networkEmailTokens)
        .where(
          and(
            eq(networkEmailTokens.tokenHash, hashOpaqueToken(input.token)),
            eq(networkEmailTokens.kind, "reset"),
          ),
        )
        .limit(1);
      const resetToken = rows[0];
      if (!resetToken || resetToken.usedAt || isExpired(resetToken.expiresAt))
        fail(400, "invalid_token");
      const passwordHash = await hashPassword(input.password);
      await db.transaction(async (tx) => {
        const consumed = await tx
          .update(networkEmailTokens)
          .set({ usedAt: new Date() })
          .where(
            and(
              eq(networkEmailTokens.id, resetToken.id),
              isNull(networkEmailTokens.usedAt),
              gt(networkEmailTokens.expiresAt, new Date()),
            ),
          );
        if (affectedRows(consumed) !== 1) fail(400, "invalid_token");
        await tx
          .update(networkAccounts)
          .set({ passwordHash })
          .where(eq(networkAccounts.id, resetToken.accountId));
        await tx
          .update(networkSessions)
          .set({ revokedAt: new Date() })
          .where(
            and(
              eq(networkSessions.accountId, resetToken.accountId),
              isNull(networkSessions.revokedAt),
            ),
          );
      });
      res.json({ message: "Password reset" });
    }),
  );

  router.get(
    "/feed",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const requestedMode = typeof req.query.mode === "string" ? req.query.mode : undefined;
      if (requestedMode && requestedMode !== "recommended" && requestedMode !== "chronological")
        fail(400, "invalid_feed_mode");
      const [savedPreference] = await db.select().from(networkFeedPreferences)
        .where(eq(networkFeedPreferences.accountId, auth.account.id)).limit(1);
      const mode = requestedMode ?? savedPreference?.mode ?? "recommended";
      const before = typeof req.query.before === "string" ? parse(idSchema, req.query.before) : undefined;
      if (mode === "chronological") {
        res.json(await getChronologicalFeed(db, auth.account.id, before));
        return;
      }
      const followingPosts = await getFollowingFeed(db, auth.account.id);
      // A new account (or an empty follow graph) should still see public content.
      const posts = followingPosts.length
        ? followingPosts
        : await getExplorePosts(db, auth.account.id, "");
      res.json({ posts, nextCursor: null });
    }),
  );

  router.get(
    "/me/posts",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const before =
        typeof req.query.before === "string"
          ? parse(idSchema, req.query.before)
          : undefined;
      const pageSize = 30;
      const conditions = [
        eq(networkPosts.authorId, auth.account.id),
        isNull(networkPosts.deletedAt),
      ];
      if (before !== undefined) conditions.push(lt(networkPosts.id, before));
      const rows = await db
        .select()
        .from(networkPosts)
        .where(and(...conditions))
        .orderBy(desc(networkPosts.id))
        .limit(pageSize + 1);
      const hasMore = rows.length > pageSize;
      const page = rows.slice(0, pageSize);
      const posts: NetworkPost[] = [];
      for (const post of page) {
        const mapped = await toNetworkPost(db, post, auth.account.id);
        if (mapped) posts.push(mapped);
      }
      res.json({
        posts,
        nextCursor: hasMore ? (page.at(-1)?.id ?? null) : null,
      });
    }),
  );

  router.post(
    "/posts",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(postBody, req.body);
      const db = requireDb();
      if (input.mediaId) {
        const media = await db
          .select()
          .from(networkMedia)
          .where(
            and(
              eq(networkMedia.id, input.mediaId),
              eq(networkMedia.ownerId, auth.account.id),
              isNull(networkMedia.deletedAt),
            ),
          )
          .limit(1);
        if (!media[0] || media[0].purpose !== "post")
          fail(400, "invalid_media");
      }
      const categoryRows = await db
        .select({ id: networkCategories.id, slug: networkCategories.slug })
        .from(networkCategories)
        .where(inArray(networkCategories.slug, input.categories));
      if (categoryRows.length !== input.categories.length)
        fail(503, "categories_not_ready");
      let postId = 0;
      await db.transaction(async (tx) => {
        const inserted = await tx.insert(networkPosts).values({
          authorId: auth.account.id,
          body: input.body,
          mediaId: input.mediaId ?? null,
          visibility: input.visibility,
        });
        postId = insertedId(inserted);
        if (!postId) fail(500, "post_creation_failed");
        await tx.insert(networkPostCategories).values(
          categoryRows.map((category) => ({
            postId,
            categoryId: category.id,
          })),
        );
      });
      const created = await db
        .select()
        .from(networkPosts)
        .where(eq(networkPosts.id, postId))
        .limit(1);
      const post = created[0]
        ? await toNetworkPost(db, created[0], auth.account.id)
        : null;
      if (!post) fail(500, "post_creation_failed");
      res.status(201).json({ post });
    }),
  );

  router.post(
    "/posts/:id/view",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const input = parse(
        z.object({
          dwellMs: z.coerce.number().int().min(0).max(300_000).default(0),
        }),
        req.body ?? {},
      );
      const rows = await db
        .select()
        .from(networkPosts)
        .where(eq(networkPosts.id, postId))
        .limit(1);
      const post = rows[0];
      if (!post || !(await visiblePost(db, post, auth.account.id)))
        fail(404, "post_not_found");
      const now = new Date();
      await db
        .insert(networkPostViews)
        .values({
          postId,
          accountId: auth.account.id,
          seenCount: 1,
          lastSeenAt: now,
          totalDwellMs: input.dwellMs,
        })
        .onDuplicateKeyUpdate({
          set: {
            seenCount: sql`${networkPostViews.seenCount} + 1`,
            lastSeenAt: now,
            totalDwellMs: sql`${networkPostViews.totalDwellMs} + ${input.dwellMs}`,
          },
        });
      if (input.dwellMs >= 2_000) {
        await db.insert(networkPostInteractions).values({
          postId,
          accountId: auth.account.id,
          kind: "read",
          dwellMs: input.dwellMs,
        });
      }
      res.json({ message: "view_recorded" });
    }),
  );

  router.post(
    "/posts/:id/click",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const rows = await db
        .select()
        .from(networkPosts)
        .where(eq(networkPosts.id, postId))
        .limit(1);
      const post = rows[0];
      if (!post || !(await visiblePost(db, post, auth.account.id)))
        fail(404, "post_not_found");
      await db.insert(networkPostInteractions).values({
        postId,
        accountId: auth.account.id,
        kind: "click",
      });
      res.json({ message: "click_recorded" });
    }),
  );

  router.post(
    "/posts/:id/like",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const rows = await db
        .select()
        .from(networkPosts)
        .where(eq(networkPosts.id, postId))
        .limit(1);
      const post = rows[0];
      if (!post || !(await visiblePost(db, post, auth.account.id)))
        fail(404, "post_not_found");
      const existing = await db
        .select({ id: networkLikes.id })
        .from(networkLikes)
        .where(
          and(
            eq(networkLikes.postId, postId),
            eq(networkLikes.accountId, auth.account.id),
          ),
        )
        .limit(1);
      if (existing.length) {
        await db
          .delete(networkLikes)
          .where(eq(networkLikes.id, existing[0]!.id));
      } else {
        let created = false;
        try {
          await db.transaction(async (tx) => {
            await tx
              .insert(networkLikes)
              .values({ postId, accountId: auth.account.id });
            await tx.insert(networkPostInteractions).values({
              postId,
              accountId: auth.account.id,
              kind: "like",
            });
          });
          created = true;
        } catch (error) {
          if (!isDuplicateError(error)) throw error;
          const concurrent = await db
            .select({ id: networkLikes.id })
            .from(networkLikes)
            .where(
              and(
                eq(networkLikes.postId, postId),
                eq(networkLikes.accountId, auth.account.id),
              ),
            )
            .limit(1);
          if (!concurrent.length) throw error;
        }
        // The like is the primary action; notification delivery must not turn a
        // successful like into a misleading 500 response.
        if (created)
          await createAccountNotification(db, {
            accountId: post.authorId,
            actorId: auth.account.id,
            kind: "like",
            entityId: postId,
          }).catch(() => undefined);
      }
      const likes = await db
        .select({ count: sql<number>`count(*)` })
        .from(networkLikes)
        .where(eq(networkLikes.postId, postId));
      res.json({
        liked: existing.length === 0,
        likeCount: Number(likes[0]?.count ?? 0),
      });
    }),
  );

  router.delete(
    "/posts/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const rows = await db
        .select()
        .from(networkPosts)
        .where(eq(networkPosts.id, postId))
        .limit(1);
      const post = rows[0];
      if (!post || post.deletedAt) fail(404, "post_not_found");
      if (
        post.authorId !== auth.account.id &&
        !(await canModerateContent(db, auth.account))
      )
        fail(403, "editor_required");
      await db.transaction(async (tx) => {
        await tx
          .update(networkPosts)
          .set({ deletedAt: new Date() })
          .where(eq(networkPosts.id, postId));
        if (post.mediaId)
          await tx
            .update(networkMedia)
            .set({ deletedAt: new Date() })
            .where(eq(networkMedia.id, post.mediaId));
      });
      res.json({ message: "Post deleted" });
    }),
  );

  router.patch(
    "/posts/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const input = parse(
        z.object({ body: z.string().trim().max(2_000) }),
        req.body,
      );
      const rows = await db
        .select()
        .from(networkPosts)
        .where(eq(networkPosts.id, postId))
        .limit(1);
      const post = rows[0];
      if (!post || post.deletedAt) fail(404, "post_not_found");
      const canModerate = await canModerateContent(db, auth.account);
      if (post.authorId !== auth.account.id && !canModerate)
        fail(403, "editor_required");
      if (!input.body && !post.mediaId) fail(400, "empty_post");
      await db
        .update(networkPosts)
        .set({ body: input.body })
        .where(eq(networkPosts.id, postId));
      const mapped = await toNetworkPost(
        db,
        { ...post, body: input.body },
        auth.account.id,
        canModerate,
      );
      if (!mapped) fail(404, "post_not_found");
      res.json({ post: mapped });
    }),
  );

  router.get(
    "/discover",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const q =
        typeof req.query.q === "string"
          ? req.query.q.trim().slice(0, 120).toLowerCase()
          : "";
      if (!q) {
        const posts = await getExplorePosts(db, auth.account.id, "");
        res.json({ users: [], posts });
        return;
      }
      const accounts = await db
        .select()
        .from(networkAccounts)
        .where(
          and(
            eq(networkAccounts.disabled, false),
            or(
              eq(networkAccounts.emailVerified, true),
              eq(networkAccounts.role, "owner"),
              eq(networkAccounts.role, "moderator"),
            ),
          ),
        )
        .orderBy(desc(networkAccounts.createdAt))
        .limit(100);
      const users: NetworkUser[] = [];
      for (const account of accounts) {
        if (
          !isDiscoverableAccount(
            account,
            account.role !== "moderator" ||
              Boolean(await getModeratorRecord(db, account.id)),
          )
        )
          continue;
        if (await isBlockedBetween(db, auth.account.id, account.id)) continue;
        if (
          q &&
          !account.displayName.toLowerCase().includes(q) &&
          !account.username?.toLowerCase().includes(q)
        )
          continue;
        users.push(await toNetworkUser(db, account, auth.account.id));
        if (users.length >= 50) break;
      }
      const posts = await getExplorePosts(db, auth.account.id, q);
      res.json({ users, posts });
    }),
  );

  router.get(
    "/posts/:id/comments",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const posts = await db.select().from(networkPosts).where(eq(networkPosts.id, postId)).limit(1);
      if (!posts[0] || !(await visiblePost(db, posts[0], auth.account.id))) fail(404, "post_not_found");
      const rows = await db
        .select({
          id: networkComments.id,
          authorId: networkComments.authorId,
          authorName: networkAccounts.displayName,
          body: networkComments.body,
          createdAt: networkComments.createdAt,
        })
        .from(networkComments)
        .innerJoin(networkAccounts, eq(networkComments.authorId, networkAccounts.id))
        .where(and(eq(networkComments.postId, postId), isNull(networkComments.deletedAt)))
        .orderBy(networkComments.id)
        .limit(100);
      res.json({ comments: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
    }),
  );

  router.post(
    "/posts/:id/comments",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(z.object({ body: z.string().trim().min(1).max(1000) }), req.body);
      const db = requireDb();
      const postId = userIdFromParams(req);
      const posts = await db.select().from(networkPosts).where(eq(networkPosts.id, postId)).limit(1);
      const post = posts[0];
      if (!post || !(await visiblePost(db, post, auth.account.id))) fail(404, "post_not_found");
      const inserted = await db.insert(networkComments).values({ postId, authorId: auth.account.id, body: input.body });
      const commentId = insertedId(inserted);
      // Comment persistence is the main action; a broken notification must not
      // make the client retry and create a duplicate comment.
      await createAccountNotification(db, {
        accountId: post.authorId,
        actorId: auth.account.id,
        kind: "comment",
        entityId: postId,
      }).catch(() => undefined);
      res.status(201).json({
        comment: {
          id: commentId,
          authorId: auth.account.id,
          authorName: auth.account.displayName,
          body: input.body,
          createdAt: new Date().toISOString(),
        },
      });
    }),
  );

  router.delete(
    "/posts/:postId/comments/:commentId",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const postId = getId(req.params.postId);
      const commentId = getId(req.params.commentId);
      const rows = await db
        .select()
        .from(networkComments)
        .where(and(eq(networkComments.id, commentId), eq(networkComments.postId, postId), isNull(networkComments.deletedAt)))
        .limit(1);
      const comment = rows[0];
      if (!comment) fail(404, "comment_not_found");
      if (comment.authorId !== auth.account.id && !(await canModerateContent(db, auth.account)))
        fail(403, "editor_required");
      await db.update(networkComments).set({ deletedAt: new Date() })
        .where(eq(networkComments.id, commentId));
      res.json({ deleted: true });
    }),
  );

  router.get(
    "/users/:id",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const id = userIdFromParams(req);
      const account = await getAccountById(db, id);
      if (
        !account ||
        !isActiveAccount(account) ||
        (id !== auth.account.id &&
          (await isBlockedBetween(db, id, auth.account.id)))
      ) {
        fail(404, "user_not_found");
      }
      const canSeeProfile =
        id === auth.account.id ||
        account.profileVisibility === "public" ||
        (await hasFollow(db, auth.account.id, id));
      const posts = canSeeProfile
        ? await getVisiblePosts(
            db,
            auth.account.id,
            (post) => post.authorId === id,
          )
        : [];
      res.json({
        user: await toNetworkUser(db, account, auth.account.id),
        posts,
      });
    }),
  );

  router.post(
    "/users/:id/follow",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const id = userIdFromParams(req);
      if (id === auth.account.id) fail(400, "cannot_follow_self");
      const target = await getAccountById(db, id);
      if (!target || !isActiveAccount(target)) fail(404, "user_not_found");
      await assertNotBlocked(db, auth.account.id, id);
      const existing = await db
        .select({ id: networkFollows.id })
        .from(networkFollows)
        .where(
          and(
            eq(networkFollows.followerId, auth.account.id),
            eq(networkFollows.followingId, id),
          ),
        )
        .limit(1);
      if (existing.length)
        await db
          .delete(networkFollows)
          .where(eq(networkFollows.id, existing[0]!.id));
      else {
        await db
          .insert(networkFollows)
          .values({ followerId: auth.account.id, followingId: id });
        await createAccountNotification(db, {
          accountId: id,
          actorId: auth.account.id,
          kind: "follow",
        });
      }
      res.json({ following: existing.length === 0 });
    }),
  );

  router.post(
    "/users/:id/block",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const id = userIdFromParams(req);
      if (id === auth.account.id) fail(400, "cannot_block_self");
      const target = await getAccountById(db, id);
      if (!target) fail(404, "user_not_found");
      const existing = await db
        .select({ id: networkBlocks.id })
        .from(networkBlocks)
        .where(
          and(
            eq(networkBlocks.blockerId, auth.account.id),
            eq(networkBlocks.blockedId, id),
          ),
        )
        .limit(1);
      if (!existing.length)
        await db
          .insert(networkBlocks)
          .values({ blockerId: auth.account.id, blockedId: id });
      await db
        .delete(networkFollows)
        .where(
          or(
            and(
              eq(networkFollows.followerId, auth.account.id),
              eq(networkFollows.followingId, id),
            ),
            and(
              eq(networkFollows.followerId, id),
              eq(networkFollows.followingId, auth.account.id),
            ),
          ),
        );
      res.json({ blocked: true });
    }),
  );

  router.get(
    "/blocked",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const blocks = await db
        .select()
        .from(networkBlocks)
        .where(eq(networkBlocks.blockerId, auth.account.id));
      const users: NetworkUser[] = [];
      for (const block of blocks) {
        const account = await getAccountById(db, block.blockedId);
        if (account)
          users.push(await toNetworkUser(db, account, auth.account.id));
      }
      res.json({ users });
    }),
  );

  router.delete(
    "/users/:id/block",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const id = userIdFromParams(req);
      await db
        .delete(networkBlocks)
        .where(
          and(
            eq(networkBlocks.blockerId, auth.account.id),
            eq(networkBlocks.blockedId, id),
          ),
        );
      res.json({ message: "User unblocked" });
    }),
  );

  router.patch(
    "/me",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(patchMeBody, req.body);
      const db = requireDb();
      const updates: Partial<typeof networkAccounts.$inferInsert> = {};
      if (input.displayName !== undefined)
        updates.displayName = input.displayName;
      if (input.bio !== undefined) updates.bio = input.bio;
      if (input.theme !== undefined) updates.theme = input.theme;
      if (input.profileVisibility !== undefined)
        updates.profileVisibility = input.profileVisibility;
      if (input.messagePrivacy !== undefined)
        updates.messagePrivacy = input.messagePrivacy;
      for (const [field, purpose] of [
        ["avatarId", "avatar"],
        ["coverId", "cover"],
      ] as const) {
        const mediaId = input[field];
        if (mediaId !== undefined) {
          if (mediaId !== null) {
            const media = await db
              .select()
              .from(networkMedia)
              .where(
                and(
                  eq(networkMedia.id, mediaId),
                  eq(networkMedia.ownerId, auth.account.id),
                  isNull(networkMedia.deletedAt),
                ),
              )
              .limit(1);
            if (!media[0] || media[0].purpose !== purpose)
              fail(400, "invalid_media");
          }
          updates[field] = mediaId;
        }
      }
      await db
        .update(networkAccounts)
        .set(updates)
        .where(eq(networkAccounts.id, auth.account.id));
      const account = await getAccountById(db, auth.account.id);
      if (!account) fail(500, "account_not_found");
      res.json({ user: await toNetworkUser(db, account, account.id) });
    }),
  );

  router.post(
    "/password/change",
    credentialRateLimit,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(changePasswordBody, req.body);
      const valid = await verifyPassword(
        input.currentPassword,
        auth.account.passwordHash,
      );
      if (!valid) fail(401, "current_password_invalid");
      const passwordHash = await hashPassword(input.password);
      const db = requireDb();
      await db
        .update(networkAccounts)
        .set({ passwordHash })
        .where(eq(networkAccounts.id, auth.account.id));
      await db
        .update(networkSessions)
        .set({ revokedAt: new Date() })
        .where(
          and(
            eq(networkSessions.accountId, auth.account.id),
            ne(networkSessions.id, auth.session.id),
            isNull(networkSessions.revokedAt),
          ),
        );
      res.json({ message: "Password changed" });
    }),
  );

  router.post(
    "/media",
    mediaRateLimit,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      if (!isMediaReady()) fail(503, "media_not_ready");
      const input = parse(mediaBody, req.body) as {
        data: string;
        mimeType: MediaMimeType;
        purpose: MediaPurpose;
      };
      if (input.purpose === "badge" && !isOwner(auth.account)) {
        fail(403, "owner_required");
      }
      if (
        input.purpose === "design" &&
        !(await hasStaffPermission(requireDb(), auth.account, "design.edit"))
      ) {
        fail(403, "permission_required");
      }
      const db = requireDb();
      const allowAnimated =
        isProfilePurpose(input.purpose) &&
        (await canUseAnimatedProfileMedia(db, auth.account));
      let mediaId: number;
      try {
        mediaId = await processAndStoreMedia(db, {
          ...input,
          ownerId: auth.account.id,
          allowAnimated,
        });
      } catch (cause) {
        const code = cause instanceof Error ? cause.message : "";
        if (code === "premium_required") fail(403, "premium_required");
        if (code === "media_too_large_or_invalid") fail(413, "media_too_large");
        if (
          [
            "media_type_mismatch",
            "media_decode_failed",
            "media_dimensions_too_large",
            "animated_limits",
            "media_reencode_failed",
          ].includes(code)
        )
          fail(400, code);
        throw cause;
      }
      res.status(201).json({ mediaId });
    }),
  );

  router.get(
    "/media/:id",
    mediaRateLimit,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const mediaId = userIdFromParams(req);
      const rows = await db
        .select()
        .from(networkMedia)
        .where(
          and(eq(networkMedia.id, mediaId), isNull(networkMedia.deletedAt)),
        )
        .limit(1);
      const media = rows[0];
      if (!media) fail(404, "media_not_found");
      const owner = await getAccountById(db, media.ownerId);
      if (!owner) fail(404, "media_not_found");
      if (requiresActiveMediaOwner(media.purpose) && !isActiveAccount(owner))
        fail(404, "media_not_found");
      if (media.purpose === "post") {
        const posts = await db
          .select()
          .from(networkPosts)
          .where(
            and(
              eq(networkPosts.mediaId, media.id),
              isNull(networkPosts.deletedAt),
            ),
          )
          .limit(1);
        const visible =
          posts[0] && (await visiblePost(db, posts[0], auth.account.id));
        if (!visible) {
          const clubEvents = await db
            .select({ id: networkClubEvents.id })
            .from(networkClubEvents)
            .innerJoin(
              networkClubMembers,
              eq(networkClubMembers.clubId, networkClubEvents.clubId),
            )
            .where(
              and(
                eq(networkClubEvents.mediaId, media.id),
                eq(networkClubMembers.accountId, auth.account.id),
              ),
            )
            .limit(1);
          if (!clubEvents[0]) fail(404, "media_not_found");
        }
      } else if (media.purpose === "badge") {
        const staffRows = await db
          .select({ accountId: networkModerators.accountId })
          .from(networkModerators)
          .where(eq(networkModerators.badgeMediaId, media.id))
          .limit(1);
        const staffOwner = staffRows[0]
          ? await getAccountById(db, staffRows[0].accountId)
          : undefined;
        if (
          auth.account.id !== media.ownerId &&
          (!staffOwner ||
            staffOwner.role !== "moderator" ||
            !isActiveAccount(staffOwner))
        ) {
          fail(404, "media_not_found");
        }
      } else if (media.purpose === "design") {
        const ownDesignUpload =
          media.ownerId === auth.account.id &&
          (await hasStaffPermission(db, auth.account, "design.edit"));
        if (
          !ownDesignUpload &&
          !(await isDesignMediaVisible(db, media.id, auth.account))
        ) {
          fail(404, "media_not_found");
        }
      } else {
        const following = await hasFollow(db, auth.account.id, owner.id);
        if (
          (await isBlockedBetween(db, auth.account.id, owner.id)) ||
          !accountCanSeeProfileMedia(auth.account, owner, following)
        ) {
          fail(404, "media_not_found");
        }
      }
      if (!isMediaReady()) fail(503, "media_not_ready");
      const decrypted = await downloadAndDecryptMedia(media);
      // ?still=1: hareketli WebP'in yalnızca ilk karesi (listelerde hareketsiz küçük avatar için).
      if (req.query.still === "1" && decrypted.mimeType === "image/webp") {
        try {
          const meta = await sharp(decrypted.body).metadata();
          if ((meta.pages ?? 1) > 1) {
            const still = await sharp(decrypted.body)
              .webp({ quality: 85 })
              .toBuffer();
            res.setHeader("Content-Type", "image/webp");
            res.setHeader("Content-Length", String(still.length));
            res.setHeader("Cache-Control", "private, no-store");
            res.end(still);
            return;
          }
        } catch {
          // Çözülemezse orijinali gönder.
        }
      }
      res.setHeader("Content-Type", decrypted.mimeType);
      res.setHeader("Content-Length", String(decrypted.byteSize));
      res.setHeader("Cache-Control", "private, no-store");
      // Yüklenen dosyalar asla kendi kaynağında çalıştırılmamalı (XSS savunması).
      res.setHeader("Content-Disposition", "inline; filename=\"media\"");
      res.setHeader("X-Content-Type-Options", "nosniff");
      res.setHeader("Content-Security-Policy", "default-src 'none'; sandbox");
      res.end(decrypted.body);
    }),
  );

  router.get(
    "/conversations",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const conversations = await db
        .select()
        .from(networkConversations)
        .where(
          or(
            eq(networkConversations.userOneId, auth.account.id),
            eq(networkConversations.userTwoId, auth.account.id),
          ),
        )
        .orderBy(desc(networkConversations.updatedAt));
      const result = [];
      for (const conversation of conversations) {
        const otherId =
          conversation.userOneId === auth.account.id
            ? conversation.userTwoId
            : conversation.userOneId;
        const other = await getAccountById(db, otherId);
        if (
          !other ||
          !isActiveAccount(other) ||
          (await isBlockedBetween(db, auth.account.id, other.id))
        )
          continue;
        try {
          await assertConversationAccess(db, conversation, auth);
        } catch (error) {
          if (error instanceof HttpError && error.status === 403) continue;
          throw error;
        }
        const last = await db
          .select()
          .from(networkMessages)
          .where(eq(networkMessages.conversationId, conversation.id))
          .orderBy(desc(networkMessages.id))
          .limit(1);
        result.push({
          id: conversation.id,
          other: await toNetworkUser(db, other, auth.account.id),
          lastMessage: last[0]?.body ?? null,
          updatedAt: conversation.updatedAt.toISOString(),
        });
      }
      res.json({ conversations: result });
    }),
  );

  router.post(
    "/conversations",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const userId = getId(
        (req.body as { userId?: unknown } | undefined)?.userId,
      );
      const db = requireDb();
      if (userId === auth.account.id) fail(400, "cannot_message_self");
      const other = await getAccountById(db, userId);
      if (!other || !isActiveAccount(other)) fail(404, "recipient_unavailable");
      await assertNotBlocked(db, auth.account.id, userId);
      if (
        other.messagePrivacy === "followers" &&
        !(await hasFollow(db, auth.account.id, userId))
      )
        fail(403, "recipient_accepts_followers_only");
      const first = Math.min(auth.account.id, userId);
      const second = Math.max(auth.account.id, userId);
      const existing = await db
        .select()
        .from(networkConversations)
        .where(
          and(
            eq(networkConversations.userOneId, first),
            eq(networkConversations.userTwoId, second),
          ),
        )
        .limit(1);
      if (existing[0]) {
        res.json({ conversationId: existing[0].id });
        return;
      }
      try {
        const inserted = await db
          .insert(networkConversations)
          .values({ userOneId: first, userTwoId: second });
        res.status(201).json({ conversationId: insertedId(inserted) });
      } catch (error) {
        if (!isDuplicateError(error)) throw error;
        const retry = await db
          .select({ id: networkConversations.id })
          .from(networkConversations)
          .where(
            and(
              eq(networkConversations.userOneId, first),
              eq(networkConversations.userTwoId, second),
            ),
          )
          .limit(1);
        if (!retry[0]) throw error;
        res.json({ conversationId: retry[0].id });
      }
    }),
  );

  router.get(
    "/conversations/:id/messages",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const db = requireDb();
      const id = userIdFromParams(req);
      const conversation = await getConversationForUser(
        db,
        id,
        auth.account.id,
      );
      if (!conversation) fail(404, "conversation_not_found");
      await assertConversationAccess(db, conversation, auth);
      const after =
        req.query.after === undefined
          ? 0
          : parse(z.coerce.number().int().nonnegative(), req.query.after);
      const messages = await db
        .select()
        .from(networkMessages)
        .where(
          and(
            eq(networkMessages.conversationId, id),
            gt(networkMessages.id, after),
          ),
        )
        .orderBy(networkMessages.id)
        .limit(100);
      res.json({
        messages: messages.map((message) => ({
          id: message.id,
          conversationId: message.conversationId,
          senderId: message.senderId,
          body: message.body,
          createdAt: message.createdAt.toISOString(),
        })),
      });
    }),
  );

  router.post(
    "/conversations/:id/messages",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(messageBody, req.body);
      const db = requireDb();
      const id = userIdFromParams(req);
      const conversation = await getConversationForUser(
        db,
        id,
        auth.account.id,
      );
      if (!conversation) fail(404, "conversation_not_found");
      await assertConversationAccess(db, conversation, auth);
      const inserted = await db.insert(networkMessages).values({
        conversationId: id,
        senderId: auth.account.id,
        body: input.body,
      });
      const messageId = insertedId(inserted);
      await db
        .update(networkConversations)
        .set({ updatedAt: new Date() })
        .where(eq(networkConversations.id, id));
      const created = await db
        .select()
        .from(networkMessages)
        .where(eq(networkMessages.id, messageId))
        .limit(1);
      const message = created[0];
      if (!message) fail(500, "message_creation_failed");
      const recipientId = conversation.userOneId === auth.account.id
        ? conversation.userTwoId
        : conversation.userOneId;
      await createAccountNotification(db, {
        accountId: recipientId,
        actorId: auth.account.id,
        kind: "message",
        entityId: conversation.id,
      });
      res.status(201).json({
        message: {
          id: message.id,
          conversationId: message.conversationId,
          senderId: message.senderId,
          body: message.body,
          createdAt: message.createdAt.toISOString(),
        },
      });
    }),
  );

  router.post(
    "/conversations/:id/calls",
    authRateLimit,
    callRateLimit,
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(z.object({ kind: z.enum(["voice", "video"]) }), req.body);
      const db = requireDb();
      const conversationId = userIdFromParams(req);
      const conversation = await getConversationForUser(db, conversationId, auth.account.id);
      if (!conversation) fail(404, "conversation_not_found");
      const recipient = await assertConversationAccess(db, conversation, auth);
      if (
        input.kind === "video" &&
        !tierHasAccess(await getPremiumTier(db, auth.account), "netter")
      ) fail(403, "premium_room_required");
      let callRoom: ReturnType<typeof startDirectCallRoom>;
      try {
        callRoom = startDirectCallRoom(auth.account, recipient.id, input.kind);
      } catch {
        fail(429, "too_many_rooms");
      }
      const body = `[[network-call:${input.kind}:${callRoom.id}]]`;
      await db.insert(networkMessages).values({ conversationId, senderId: auth.account.id, body });
      await db.update(networkConversations).set({ updatedAt: new Date() }).where(eq(networkConversations.id, conversationId));
      await createAccountNotification(db, {
        accountId: recipient.id,
        actorId: auth.account.id,
        kind: "call",
        entityId: conversationId,
      });
      res.status(201).json({ roomId: callRoom.id });
    }),
  );

  router.post(
    "/reports",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      const input = parse(reportBody, req.body);
      const db = requireDb();
      if (input.userId) {
        const target = await getAccountById(db, input.userId);
        if (!target) fail(404, "report_target_not_found");
      }
      if (input.postId) {
        const post = await db
          .select({ id: networkPosts.id })
          .from(networkPosts)
          .where(eq(networkPosts.id, input.postId))
          .limit(1);
        if (!post.length) fail(404, "report_target_not_found");
      }
      await db.insert(networkReports).values({
        reporterId: auth.account.id,
        userId: input.userId ?? null,
        postId: input.postId ?? null,
        reason: input.reason,
        details: input.details ?? null,
      });
      res.status(201).json({ message: "Report received" });
    }),
  );

  router.post("/beta-feedback", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const input = parse(z.object({ category: z.enum(["bug", "idea", "usability", "other"]), message: z.string().trim().min(10).max(3000) }).strict(), req.body);
    const db = requireDb();
    await db.insert(networkBetaFeedback).values({ accountId: auth.account.id, category: input.category, message: input.message });
    res.status(201).json({ message: "Geri bildirimin kaydedildi." });
  }));

  router.get("/beta-feedback/mine", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const rows = await requireDb().select({ id: networkBetaFeedback.id, category: networkBetaFeedback.category, message: networkBetaFeedback.message, status: networkBetaFeedback.status, createdAt: networkBetaFeedback.createdAt, updatedAt: networkBetaFeedback.updatedAt }).from(networkBetaFeedback).where(eq(networkBetaFeedback.accountId, auth.account.id)).orderBy(desc(networkBetaFeedback.createdAt)).limit(50);
    res.json({ feedback: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() })) });
  }));

  router.get("/admin/beta-feedback", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    if (!isOwner(auth.account)) fail(403, "owner_required");
    const rows = await requireDb().select({ id: networkBetaFeedback.id, accountId: networkBetaFeedback.accountId, displayName: networkAccounts.displayName, username: networkAccounts.username, category: networkBetaFeedback.category, message: networkBetaFeedback.message, status: networkBetaFeedback.status, createdAt: networkBetaFeedback.createdAt, updatedAt: networkBetaFeedback.updatedAt }).from(networkBetaFeedback).innerJoin(networkAccounts, eq(networkBetaFeedback.accountId, networkAccounts.id)).orderBy(desc(networkBetaFeedback.createdAt)).limit(500);
    res.json({ feedback: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString(), updatedAt: row.updatedAt.toISOString() })) });
  }));

  router.patch("/admin/beta-feedback/:id", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    if (!isOwner(auth.account)) fail(403, "owner_required");
    const id = userIdFromParams(req);
    const input = parse(z.object({ status: z.enum(["open", "reviewing", "resolved"]) }).strict(), req.body);
    const result = await requireDb().update(networkBetaFeedback).set({ status: input.status, updatedAt: new Date() }).where(eq(networkBetaFeedback.id, id));
    if (affectedRows(result) === 0) fail(404, "feedback_not_found");
    res.json({ message: "Durum güncellendi." });
  }));

  router.get("/admin/accounts", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const permissions = await getAccountPermissions(requireDb(), auth.account);
    if (!permissions.includes("accounts.moderate")) fail(403, "admin_required");
    const query = typeof req.query.q === "string" ? req.query.q.trim().slice(0, 80) : "";
    if (query.length < 2) { res.json({ accounts: [] }); return; }
    const escaped = query.replace(/[\\%_]/g, (char) => `\\${char}`);
    const searchCondition = or(like(networkAccounts.displayName, `%${escaped}%`), like(networkAccounts.username, `${escaped}%`));
    if (!searchCondition) fail(400, "invalid_search");
    const conditions = [searchCondition];
    if (auth.account.role !== "owner") conditions.push(eq(networkAccounts.role, "member"));
    const rows = await requireDb().select({ id: networkAccounts.id, displayName: networkAccounts.displayName, username: networkAccounts.username, role: networkAccounts.role, disabled: networkAccounts.disabled, createdAt: networkAccounts.createdAt }).from(networkAccounts).where(and(...conditions)).orderBy(desc(networkAccounts.id)).limit(50);
    res.json({ accounts: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
  }));

  router.patch("/admin/accounts/:id/suspension", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const db = requireDb();
    const permissions = await getAccountPermissions(db, auth.account);
    if (!permissions.includes("accounts.moderate")) fail(403, "admin_required");
    const accountId = userIdFromParams(req);
    const input = parse(z.union([
      z.object({ action: z.enum(["freeze", "ban", "restore"]), reason: z.string().trim().min(5).max(500) }).strict(),
      z.object({ suspended: z.boolean(), reason: z.string().trim().min(5).max(500) }).strict(),
    ]), req.body);
    const action = "action" in input ? input.action : input.suspended ? "freeze" : "restore";
    const suspended = action !== "restore";
    const [target] = await db.select().from(networkAccounts).where(eq(networkAccounts.id, accountId)).limit(1);
    if (!target) fail(404, "account_not_found");
    if (target.id === auth.account.id || target.role === "owner" || (target.role !== "member" && !isOwner(auth.account))) fail(403, "account_action_forbidden");
    if (target.disabled === suspended) fail(409, suspended ? "account_already_suspended" : "account_not_suspended");
    await db.transaction(async (tx) => {
      await tx.update(networkAccounts).set({ disabled: suspended }).where(eq(networkAccounts.id, target.id));
      if (suspended) await tx.update(networkSessions).set({ revokedAt: new Date() }).where(and(eq(networkSessions.accountId, target.id), isNull(networkSessions.revokedAt)));
      await tx.insert(networkAccountModerationActions).values({ targetAccountId: target.id, targetName: target.displayName, actorAccountId: auth.account.id, action, reason: input.reason });
    });
    res.json({ suspended, action });
  }));

  router.get("/admin/account-actions", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const permissions = await getAccountPermissions(requireDb(), auth.account);
    if (!permissions.includes("accounts.moderate")) fail(403, "admin_required");
    const rows = await requireDb().select({ id: networkAccountModerationActions.id, targetName: networkAccountModerationActions.targetName, action: networkAccountModerationActions.action, reason: networkAccountModerationActions.reason, createdAt: networkAccountModerationActions.createdAt, actorName: networkAccounts.displayName }).from(networkAccountModerationActions).leftJoin(networkAccounts, eq(networkAccountModerationActions.actorAccountId, networkAccounts.id)).orderBy(desc(networkAccountModerationActions.createdAt)).limit(200);
    res.json({ actions: rows.map((row) => ({ ...row, createdAt: row.createdAt.toISOString() })) });
  }));

  router.get("/games/yilan/leaderboard", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const limit = Math.min(50, Math.max(1, Number(req.query.limit) || 20));
    const rows = await requireDb().select({ accountId: networkGameScores.accountId, displayName: networkAccounts.displayName, username: networkAccounts.username, bestScore: networkGameScores.bestScore, totalPoints: networkGameScores.totalPoints, gamesPlayed: networkGameScores.gamesPlayed })
      .from(networkGameScores).innerJoin(networkAccounts, eq(networkGameScores.accountId, networkAccounts.id))
      .where(and(eq(networkGameScores.game, "yilan"), eq(networkAccounts.disabled, false)))
      .orderBy(desc(networkGameScores.totalPoints), desc(networkGameScores.bestScore), networkGameScores.accountId).limit(limit);
    res.json({ leaderboard: rows });
  }));

  router.post("/games/yilan/score", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    const input = parse(z.object({ score: z.number().int().min(10).max(30000), durationSeconds: z.number().int().min(5).max(3600) }).strict(), req.body);
    if (input.score % 10 !== 0 || input.score > input.durationSeconds * 30) fail(400, "invalid_game_score");
    const db = requireDb();
    const [previous] = await db.select({ updatedAt: networkGameScores.updatedAt }).from(networkGameScores)
      .where(and(eq(networkGameScores.game, "yilan"), eq(networkGameScores.accountId, auth.account.id))).limit(1);
    if (previous && Date.now() - previous.updatedAt.getTime() < 10_000) fail(429, "game_score_cooldown");
    await db.insert(networkGameScores).values({ game: "yilan", accountId: auth.account.id, bestScore: input.score, totalPoints: input.score, gamesPlayed: 1 })
      .onDuplicateKeyUpdate({ set: { bestScore: sql`GREATEST(${networkGameScores.bestScore}, ${input.score})`, totalPoints: sql`${networkGameScores.totalPoints} + ${input.score}`, gamesPlayed: sql`${networkGameScores.gamesPlayed} + 1`, updatedAt: new Date() } });
    res.json({ saved: true, score: input.score });
  }));

  // Güvenlik duvarı durumu: yalnızca sahip görür. Sayaçlar, son olaylar ve
  // izinli Host listesi döner; hiçbir sır/istek gövdesi döndürülmez.
  router.get("/admin/security-status", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    if (!isOwner(auth.account)) fail(403, "owner_required");
    res.json(guardSummary(50));
  }));

  router.get("/admin/system-status", asyncRoute(async (req, res) => {
    const auth = await authenticate(req);
    if (!isOwner(auth.account)) fail(403, "owner_required");
    const db = requireDb();
    const [accounts, posts, clubs, openReports, openFeedback] = await Promise.all([
      db.select({ count: sql<number>`count(*)` }).from(networkAccounts).where(eq(networkAccounts.disabled, false)),
      db.select({ count: sql<number>`count(*)` }).from(networkPosts).where(isNull(networkPosts.deletedAt)),
      db.select({ count: sql<number>`count(*)` }).from(networkClubs),
      db.select({ count: sql<number>`count(*)` }).from(networkReports).where(eq(networkReports.status, "open")),
      db.select({ count: sql<number>`count(*)` }).from(networkBetaFeedback).where(ne(networkBetaFeedback.status, "resolved")),
    ]);
    res.json({ status: "ok", version: NETWORK_VERSION, database: "connected", activeAccounts: Number(accounts[0]?.count ?? 0), posts: Number(posts[0]?.count ?? 0), clubs: Number(clubs[0]?.count ?? 0), openReports: Number(openReports[0]?.count ?? 0), pendingFeedback: Number(openFeedback[0]?.count ?? 0), checkedAt: new Date().toISOString() });
  }));

  router.get(
    "/admin/reports",
    asyncRoute(async (req, res) => {
      const auth = await authenticateContentModerator(req);
      const db = requireDb();
      const reports = await db
        .select()
        .from(networkReports)
        .orderBy(desc(networkReports.createdAt))
        .limit(500);
      const enriched = [];
      for (const report of reports) {
        let post: NetworkPost | null = null;
        if ((await canModerateContent(db, auth.account)) && report.postId) {
          const rows = await db
            .select()
            .from(networkPosts)
            .where(eq(networkPosts.id, report.postId))
            .limit(1);
          if (rows[0] && !rows[0].deletedAt)
            post = await toNetworkPost(db, rows[0], auth.account.id, true);
        }
        enriched.push({ ...report, post });
      }
      res.json({ reports: enriched });
    }),
  );

  router.post(
    "/admin/reports/:id/resolve",
    asyncRoute(async (req, res) => {
      const auth = await authenticateContentModerator(req);
      const db = requireDb();
      const id = userIdFromParams(req);
      await db
        .update(networkReports)
        .set({
          status: "resolved",
          resolvedBy: auth.account.id,
          resolvedAt: new Date(),
        })
        .where(eq(networkReports.id, id));
      res.json({ message: "Report resolved" });
    }),
  );

  router.post(
    "/admin/invites",
    asyncRoute(async (req, res) => {
      const auth = await authenticateInviteManager(req);
      const input = parse(inviteBody, req.body ?? {});
      const db = requireDb();
      const token = randomOpaqueToken(32);
      const expiresAt = new Date(Date.now() + input.days * 24 * 60 * 60 * 1000);
      await db.insert(networkInvites).values({
        tokenHash: hashOpaqueToken(token),
        createdBy: auth.account.id,
        expiresAt,
      });
      res
        .status(201)
        .json({ inviteToken: token, expiresAt: expiresAt.toISOString() });
    }),
  );

  router.get(
    "/admin/invites",
    asyncRoute(async (req, res) => {
      await authenticateInviteManager(req);
      const db = requireDb();
      const invites = await db
        .select({
          id: networkInvites.id,
          expiresAt: networkInvites.expiresAt,
          usedAt: networkInvites.usedAt,
          createdAt: networkInvites.createdAt,
          createdBy: networkInvites.createdBy,
        })
        .from(networkInvites)
        .orderBy(desc(networkInvites.createdAt))
        .limit(500);
      res.json({ invites });
    }),
  );

  router.post(
    "/admin/updates/notify",
    asyncRoute(async (req, res) => {
      const auth = await authenticate(req);
      if (!isOwner(auth.account)) fail(403, "owner_required");
      const input = parse(z.object({
        version: z.string().regex(/^\d+\.\d+\.\d+$/),
        message: z.string().trim().max(120).default("Yeni sürüm hazır. Uygulamayı açarak otomatik güncellemeyi al."),
      }).strict(), req.body);
      const db = requireDb();
      const tokens = await db.select({ accountId: networkPushTokens.accountId, token: networkPushTokens.token, soundEnabled: networkPushTokens.soundEnabled, notificationPreferences: networkPushTokens.notificationPreferences, quietStart: networkPushTokens.quietStart, quietEnd: networkPushTokens.quietEnd })
        .from(networkPushTokens).where(eq(networkPushTokens.platform, "android")).limit(5_000);
      const accountIds = [...new Set(tokens.map((item) => item.accountId))];
      if (accountIds.length) {
        await db.insert(networkNotifications).values(accountIds.map((accountId) => ({ accountId, actorId: auth.account.id, kind: "update" as const, entityId: null })));
      }
      const currentMinute = new Date().getHours() * 60 + new Date().getMinutes();
      const isQuiet = (start: string | null, end: string | null) => {
        if (!start || !end) return false;
        const [sh, sm] = start.split(":").map(Number); const [eh, em] = end.split(":").map(Number);
        const from = sh * 60 + sm; const to = eh * 60 + em;
        return from === to ? false : from < to ? currentMinute >= from && currentMinute < to : currentMinute >= from || currentMinute < to;
      };
      const eligibleTokens = tokens.filter((item) => {
        try { const prefs = JSON.parse(item.notificationPreferences) as { enabled?: Record<string, boolean> }; return prefs.enabled?.update !== false && !isQuiet(item.quietStart, item.quietEnd); }
        catch { return !isQuiet(item.quietStart, item.quietEnd); }
      });
      let accepted = 0;
      for (let offset = 0; offset < eligibleTokens.length; offset += 100) {
        const batch = eligibleTokens.slice(offset, offset + 100);
        try {
          const response = await fetch("https://exp.host/--/api/v2/push/send", {
            method: "POST",
            headers: { "Content-Type": "application/json", Accept: "application/json" },
            body: JSON.stringify(batch.map((item) => {
              let sound = item.soundEnabled;
              try { sound = sound && (JSON.parse(item.notificationPreferences) as { sounds?: Record<string, boolean> }).sounds?.update !== false; } catch { /* Keep existing global sound setting. */ }
              return { to: item.token, title: `NETWORK ${input.version} hazır`, body: input.message, ...(sound ? { sound: "default" } : {}), priority: "high", data: { kind: "update", version: input.version } };
            })),
            signal: AbortSignal.timeout(8_000),
          });
          if (!response.ok) continue;
          const result = await response.json() as { data?: Array<{ status?: string; details?: { error?: string } }> };
          accepted += (result.data ?? []).filter((ticket) => ticket.status === "ok").length;
          const invalid = (result.data ?? []).map((ticket, index) => ticket.details?.error === "DeviceNotRegistered" ? batch[index]?.token : null).filter((token): token is string => Boolean(token));
          if (invalid.length) await db.delete(networkPushTokens).where(inArray(networkPushTokens.token, invalid));
        } catch {
          // In-app update notices remain available; a later retry can send the OS push.
        }
      }
      res.json({ notifiedAccounts: accountIds.length, androidDevices: tokens.length, acceptedPushes: accepted });
    }),
  );

  registerStaffRoutes(router, { authenticate, requireDb, fail });
  registerCommunityRoutes(router, {
    authenticate,
    requireDb,
    fail,
    visiblePost,
    toNetworkPost,
    assertConversationAccess,
  });
  registerRoomRoutes(router, { authenticate, requireDb, fail });
  registerStreamRoutes(router, { authenticate, requireDb, fail });
  registerDesignRoutes(router, { authenticate, requireDb, fail });
  const gameRuntime = registerGameRoutes(router, { authenticate, requireDb, fail });

  router.use((error: unknown, _req: Request, res: Response, _next: unknown) => {
    if (res.headersSent) return;
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.code });
      return;
    }
    // Beklenmeyen hatalar sessizce yutulmaz: sır içermeyen kısa kod + yığın
    // yalnızca sunucu günlüğüne yazılır (teşhis için gerekli).
    const code = errorCode(error);
    // Veritabanı erişilemezse 503: istemci "yeniden dene" davranışı göstermeli,
    // 500 ise gerçek bir yazılım hatasıdır.
    const unavailable =
      code.startsWith("ER_") || code === "ECONNREFUSED" || code === "ETIMEDOUT" || code === "PROTOCOL_CONNECTION_LOST";
    console.error("[network] unhandled route error", {
      code,
      message: error instanceof Error ? error.message : String(error),
    });
    res
      .status(unavailable ? 503 : 500)
      .json({ error: unavailable ? "database_unavailable" : "internal_error" });
  });

  app.use("/api/network", router);
  if (server) gameRuntime.attach(server);
}
