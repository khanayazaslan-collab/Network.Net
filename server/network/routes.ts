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
import { and, desc, eq, gt, isNull, lt, ne, or, sql } from "drizzle-orm";
import { z } from "zod";
import {
  networkAccounts,
  networkBlocks,
  networkBootstrap,
  networkConversations,
  networkEmailTokens,
  networkFollows,
  networkInvites,
  networkLikes,
  networkMedia,
  networkMessages,
  networkPosts,
  networkReports,
  networkSessions,
  networkModerators,
  type NetworkAccount,
} from "../../drizzle/schema";
import type { NetworkPost, NetworkUser } from "../../shared/network";
import { getNetworkDb, type NetworkDb } from "./db";
import { getNetworkConfig, isMailReady, isMediaReady } from "./config";
import {
  constantTimeEqual,
  displayNameSchema,
  emailSchema,
  hashOpaqueToken,
  hashPassword,
  idSchema,
  isExpired,
  normalizeEmail,
  PASSWORD_MAX_LENGTH,
  PASSWORD_MIN_LENGTH,
  passwordSchema,
  randomOpaqueToken,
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
  getAccountPermissions,
  getModeratorRecord,
  hasStaffPermission,
  isValidStaffUsername,
  isOwner,
  isActiveAccount,
  ownerCapabilities,
} from "./permissions";
import { isDesignMediaVisible, registerDesignRoutes } from "./design";
import { registerStaffRoutes } from "./staff";
import { registerRoomRoutes } from "./rooms";

const GENERIC_RECOVERY_MESSAGE =
  "If the account is eligible, an email will be sent shortly.";
const GENERIC_REGISTRATION_MESSAGE =
  "Registration received. Check your email to verify your account.";
const NETWORK_VERSION = "network-1";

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

function fail(status: number, code: string): never {
  throw new HttpError(status, code);
}

function parse<T>(schema: z.ZodType<T>, value: unknown): T {
  const result = schema.safeParse(value);
  if (!result.success)
    fail(400, result.error.issues[0]?.message ?? "invalid_input");
  return result.data;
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

function makeRateLimiter(windowMs: number, limit: number): RequestHandler {
  const buckets = new Map<string, { count: number; resetAt: number }>();
  return (req, res, next) => {
    const now = Date.now();
    const key = `${req.ip ?? "unknown"}:${req.path}`;
    const bucket = buckets.get(key);
    if (!bucket || bucket.resetAt <= now) {
      buckets.set(key, { count: 1, resetAt: now + windowMs });
      next();
      return;
    }
    bucket.count += 1;
    if (bucket.count > limit) {
      res.status(429).json({ error: "rate_limited" });
      return;
    }
    next();
  };
}

const standardRateLimit = makeRateLimiter(60_000, 120);
const authRateLimit = makeRateLimiter(60_000, 12);
const mediaRateLimit = makeRateLimiter(60_000, 30);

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
    canEditContent:
      capabilities.canEditContent || permissions.includes("content.moderate"),
    following,
    restricted: !canSeePrivateFields,
    followerCount: await countFollowers(db, account.id),
    followingCount: await countFollowing(db, account.id),
  };
}

async function authenticate(req: Request): Promise<SessionAuth> {
  const rawToken = bearerToken(req);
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
  const token = randomOpaqueToken(32);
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
    tokenHash: hashOpaqueToken(token),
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
  inviteToken: z.string().min(16).max(512),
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
const resetBody = z.object({
  token: z.string().min(16).max(512),
  password: passwordSchema,
});
const postBody = z
  .object({
    body: z.string().trim().max(2_000).default(""),
    mediaId: idSchema.optional(),
    visibility: z.enum(["public", "followers", "private"]).default("public"),
  })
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

export function registerNetworkRoutes(app: Express): void {
  const router = express.Router();
  // Oda uç noktaları sık polling yapar; kendi (daha yüksek) sınırını rooms.ts uygular.
  router.use((req, res, next) => {
    if (req.path.startsWith("/rooms")) {
      next();
      return;
    }
    standardRateLimit(req, res, next);
  });
  router.use((_req, res, next) => {
    res.setHeader("Cache-Control", "private, no-store");
    res.setHeader("X-Content-Type-Options", "nosniff");
    next();
  });

  router.get(
    "/status",
    asyncRoute(async (_req, res) => {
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
          initialized = admins.length > 0;
        } catch {
          initialized = false;
        }
      }
      res.json({
        initialized,
        mailReady: isMailReady(),
        mediaReady: isMediaReady(),
        anonymousAvailable: false,
        version: NETWORK_VERSION,
      });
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
      const token = randomOpaqueToken(32);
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
          tokenHash: hashOpaqueToken(token),
          expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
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
    asyncRoute(async (req, res) => {
      const input = parse(registerBody, req.body);
      if (!isMailReady()) fail(503, "mail_not_ready");
      const db = requireDb();
      const email = normalizeEmail(input.email);
      const passwordHash = await hashPassword(input.password);
      const token = randomOpaqueToken(32);
      try {
        await db.transaction(async (tx) => {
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
            tokenHash: hashOpaqueToken(token),
            expiresAt: new Date(Date.now() + 24 * 60 * 60 * 1000),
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
          : isValidStaffUsername(identifier)
            ? and(
                eq(networkAccounts.username, identifier.toLowerCase()),
                eq(networkAccounts.role, "moderator"),
              )
            : eq(networkAccounts.email, email);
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
      res.json({ token, user: await toNetworkUser(db, account, account.id) });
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
      res.json({ message: "Logged out" });
    }),
  );

  router.post(
    "/email/resend",
    authRateLimit,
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
            24 * 60 * 60 * 1000,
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
    asyncRoute(async (req, res) => {
      const input = parse(tokenBody, req.body);
      const db = requireDb();
      const rows = await db
        .select()
        .from(networkEmailTokens)
        .where(
          and(
            eq(networkEmailTokens.tokenHash, hashOpaqueToken(input.token)),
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
      res.json({ message: "Email verified" });
    }),
  );

  router.post(
    "/password/forgot",
    authRateLimit,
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
    authRateLimit,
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
      res.json({ posts: await getVisiblePosts(db, auth.account.id) });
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
      const inserted = await db.insert(networkPosts).values({
        authorId: auth.account.id,
        body: input.body,
        mediaId: input.mediaId ?? null,
        visibility: input.visibility,
      });
      const postId = insertedId(inserted);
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
        await db
          .insert(networkLikes)
          .values({ postId, accountId: auth.account.id });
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
      const posts = await getVisiblePosts(
        db,
        auth.account.id,
        (post) => !q || post.body.toLowerCase().includes(q),
      );
      res.json({ users, posts });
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
      else
        await db
          .insert(networkFollows)
          .values({ followerId: auth.account.id, followingId: id });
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
    authRateLimit,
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
        if (!posts[0] || !(await visiblePost(db, posts[0], auth.account.id)))
          fail(404, "media_not_found");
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

  registerStaffRoutes(router, { authenticate, requireDb, fail });
  registerRoomRoutes(router, { authenticate, requireDb, fail });
  registerDesignRoutes(router, { authenticate, requireDb, fail });

  router.use((error: unknown, _req: Request, res: Response, _next: unknown) => {
    if (res.headersSent) return;
    if (error instanceof HttpError) {
      res.status(error.status).json({ error: error.code });
      return;
    }
    res.status(500).json({ error: "internal_error" });
  });

  app.use("/api/network", router);
}
