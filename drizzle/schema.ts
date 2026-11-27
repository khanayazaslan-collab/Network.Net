import {
  boolean,
  index,
  int,
  mysqlEnum,
  mysqlTable,
  text,
  longtext,
  timestamp,
  uniqueIndex,
  varchar,
} from "drizzle-orm/mysql-core";

/**
 * Existing Manus OAuth user table. It is intentionally preserved; NETWORK's
 * independent email/password accounts live in the prefixed tables below.
 */
export const users = mysqlTable("users", {
  id: int("id").autoincrement().primaryKey(),
  openId: varchar("openId", { length: 64 }).notNull().unique(),
  name: text("name"),
  email: varchar("email", { length: 320 }),
  loginMethod: varchar("loginMethod", { length: 64 }),
  role: mysqlEnum("role", ["user", "admin"]).default("user").notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  lastSignedIn: timestamp("lastSignedIn").defaultNow().notNull(),
});

export type User = typeof users.$inferSelect;
export type InsertUser = typeof users.$inferInsert;

export const networkAccounts = mysqlTable(
  "network_accounts",
  {
    id: int("id").autoincrement().primaryKey(),
    email: varchar("email", { length: 320 }).unique(),
    username: varchar("username", { length: 64 }).unique(),
    passwordHash: varchar("passwordHash", { length: 512 }).notNull(),
    displayName: varchar("displayName", { length: 120 }).notNull(),
    badge: varchar("badge", { length: 64 }).notNull().default(""),
    bio: varchar("bio", { length: 2000 }).notNull().default(""),
    avatarId: int("avatarId"),
    coverId: int("coverId"),
    theme: mysqlEnum("theme", ["light", "dark"]).notNull().default("light"),
    profileVisibility: mysqlEnum("profileVisibility", ["public", "private"])
      .notNull()
      .default("public"),
    messagePrivacy: mysqlEnum("messagePrivacy", ["members", "followers"])
      .notNull()
      .default("members"),
    role: mysqlEnum("role", ["member", "admin", "owner", "moderator"])
      .notNull()
      .default("member"),
    emailVerified: boolean("emailVerified").notNull().default(false),
    disabled: boolean("disabled").notNull().default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("network_accounts_display_name_idx").on(table.displayName)],
);
export type NetworkAccount = typeof networkAccounts.$inferSelect;
export type InsertNetworkAccount = typeof networkAccounts.$inferInsert;

/**
 * Privileged staff details are kept separate from the account row so a
 * moderator can never acquire owner entitlements or the founder badge by
 * changing the visual design configuration.
 */
export const networkModerators = mysqlTable(
  "network_moderators",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    permissions: text("permissions").notNull(),
    badgeMediaId: int("badgeMediaId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_moderators_account_unique").on(table.accountId),
  ],
);
export type NetworkModerator = typeof networkModerators.$inferSelect;
export type InsertNetworkModerator = typeof networkModerators.$inferInsert;

export const networkEntitlements = mysqlTable(
  "network_entitlements",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    kind: mysqlEnum("kind", ["premium"]).notNull(),
    source: mysqlEnum("source", ["owner", "admin", "purchase"]).notNull(),
    expiresAt: timestamp("expiresAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_entitlements_account_kind_unique").on(
      table.accountId,
      table.kind,
    ),
  ],
);

export const networkBootstrap = mysqlTable("network_bootstrap", {
  id: int("id").primaryKey(),
  adminId: int("adminId"),
  initializedAt: timestamp("initializedAt"),
});

export const networkInvites = mysqlTable(
  "network_invites",
  {
    id: int("id").autoincrement().primaryKey(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    createdBy: int("createdBy")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    expiresAt: timestamp("expiresAt").notNull(),
    usedAt: timestamp("usedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_invites_active_idx").on(table.expiresAt, table.usedAt),
  ],
);

export const networkSessions = mysqlTable(
  "network_sessions",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expiresAt").notNull(),
    revokedAt: timestamp("revokedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_sessions_account_idx").on(table.accountId, table.expiresAt),
  ],
);

export const networkEmailTokens = mysqlTable(
  "network_email_tokens",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    kind: mysqlEnum("kind", ["verify", "reset"]).notNull(),
    tokenHash: varchar("tokenHash", { length: 64 }).notNull().unique(),
    expiresAt: timestamp("expiresAt").notNull(),
    usedAt: timestamp("usedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_email_tokens_account_kind_idx").on(
      table.accountId,
      table.kind,
    ),
  ],
);

export const networkMedia = mysqlTable(
  "network_media",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerId: int("ownerId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    purpose: mysqlEnum("purpose", [
      "post",
      "avatar",
      "cover",
      "badge",
      "design",
    ]).notNull(),
    mimeType: varchar("mimeType", { length: 64 }).notNull(),
    byteSize: int("byteSize").notNull(),
    width: int("width").notNull(),
    height: int("height").notNull(),
    storageKey: varchar("storageKey", { length: 255 }).notNull().unique(),
    objectKey: varchar("objectKey", { length: 128 }).notNull(),
    nonce: varchar("nonce", { length: 64 }).notNull(),
    authTag: varchar("authTag", { length: 64 }).notNull(),
    deletedAt: timestamp("deletedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_media_owner_idx").on(table.ownerId, table.deletedAt),
  ],
);

export const networkPosts = mysqlTable(
  "network_posts",
  {
    id: int("id").autoincrement().primaryKey(),
    authorId: int("authorId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    mediaId: int("mediaId"),
    visibility: mysqlEnum("visibility", ["public", "followers", "private"])
      .notNull()
      .default("public"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    deletedAt: timestamp("deletedAt"),
  },
  (table) => [
    index("network_posts_feed_idx").on(
      table.createdAt,
      table.deletedAt,
      table.authorId,
    ),
  ],
);

export const networkFollows = mysqlTable(
  "network_follows",
  {
    id: int("id").autoincrement().primaryKey(),
    followerId: int("followerId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    followingId: int("followingId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_follows_pair_unique").on(
      table.followerId,
      table.followingId,
    ),
    index("network_follows_following_idx").on(table.followingId),
  ],
);

export const networkLikes = mysqlTable(
  "network_likes",
  {
    id: int("id").autoincrement().primaryKey(),
    postId: int("postId")
      .notNull()
      .references(() => networkPosts.id, { onDelete: "cascade" }),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_likes_post_account_unique").on(
      table.postId,
      table.accountId,
    ),
    index("network_likes_post_idx").on(table.postId),
  ],
);

export const networkBlocks = mysqlTable(
  "network_blocks",
  {
    id: int("id").autoincrement().primaryKey(),
    blockerId: int("blockerId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    blockedId: int("blockedId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_blocks_pair_unique").on(
      table.blockerId,
      table.blockedId,
    ),
  ],
);

export const networkConversations = mysqlTable(
  "network_conversations",
  {
    id: int("id").autoincrement().primaryKey(),
    userOneId: int("userOneId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    userTwoId: int("userTwoId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_conversations_pair_unique").on(
      table.userOneId,
      table.userTwoId,
    ),
    index("network_conversations_user_two_idx").on(table.userTwoId),
  ],
);

export const networkMessages = mysqlTable(
  "network_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    conversationId: int("conversationId")
      .notNull()
      .references(() => networkConversations.id, { onDelete: "cascade" }),
    senderId: int("senderId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    body: text("body").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_messages_conversation_idx").on(
      table.conversationId,
      table.id,
    ),
  ],
);

export const networkReports = mysqlTable(
  "network_reports",
  {
    id: int("id").autoincrement().primaryKey(),
    reporterId: int("reporterId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    userId: int("userId").references(() => networkAccounts.id, {
      onDelete: "set null",
    }),
    postId: int("postId").references(() => networkPosts.id, {
      onDelete: "set null",
    }),
    reason: varchar("reason", { length: 160 }).notNull(),
    details: text("details"),
    status: mysqlEnum("status", ["open", "resolved"]).notNull().default("open"),
    resolvedBy: int("resolvedBy"),
    resolvedAt: timestamp("resolvedAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_reports_status_idx").on(table.status, table.createdAt),
  ],
);

/**
 * Singleton web-only site design state. JSON is stored as text deliberately so
 * the application owns validation and can add fields without relying on the
 * managed MySQL JSON implementation/version.
 */
export const networkDesignState = mysqlTable("network_design_state", {
  id: int("id").primaryKey(),
  draft: longtext("draft").notNull(),
  published: longtext("published").notNull(),
  previous: longtext("previous"),
  revision: int("revision").notNull().default(0),
  publishedAt: timestamp("publishedAt"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});
export type NetworkDesignState = typeof networkDesignState.$inferSelect;
export type InsertNetworkDesignState = typeof networkDesignState.$inferInsert;
