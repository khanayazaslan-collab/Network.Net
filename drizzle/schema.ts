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
    tier: mysqlEnum("tier", ["netter", "networker", "netrunner"])
      .notNull()
      .default("netter"),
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

/** Checkout state and iyzico subscription references; payment card data stays with iyzico. */
export const networkPremiumPayments = mysqlTable(
  "network_premium_payments",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    checkoutId: varchar("checkoutId", { length: 64 }).notNull().unique(),
    checkoutToken: varchar("checkoutToken", { length: 128 }).unique(),
    checkoutFormContent: longtext("checkoutFormContent"),
    subscriptionReferenceCode: varchar("subscriptionReferenceCode", {
      length: 128,
    }).unique(),
    tier: mysqlEnum("premiumTier", [
      "netter",
      "networker",
      "netrunner",
    ]).notNull(),
    period: mysqlEnum("period", ["monthly", "yearly"]).notNull(),
    status: mysqlEnum("status", [
      "pending",
      "active",
      "failed",
      "canceled",
      "unpaid",
    ])
      .notNull()
      .default("pending"),
    expiresAt: timestamp("expiresAt"),
    lastWebhookAt: varchar("lastWebhookAt", { length: 32 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    index("network_premium_payments_account_idx").on(table.accountId),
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

export const networkComments = mysqlTable(
  "network_comments",
  {
    id: int("id").autoincrement().primaryKey(),
    postId: int("postId").notNull().references(() => networkPosts.id, { onDelete: "cascade" }),
    authorId: int("authorId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    body: varchar("body", { length: 1000 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    deletedAt: timestamp("deletedAt"),
  },
  (table) => [index("network_comments_post_idx").on(table.postId, table.id)],
);

export const networkNotifications = mysqlTable(
  "network_notifications",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    actorId: int("actorId").references(() => networkAccounts.id, { onDelete: "set null" }),
    kind: mysqlEnum("kind", ["message", "like", "comment", "follow", "call", "update", "event"]).notNull(),
    entityId: int("entityId"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    readAt: timestamp("readAt"),
  },
  (table) => [index("network_notifications_account_idx").on(table.accountId, table.readAt, table.id)],
);

export const networkPushTokens = mysqlTable(
  "network_push_tokens",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    token: varchar("token", { length: 255 }).notNull().unique(),
    platform: mysqlEnum("platform", ["ios", "android"]).notNull(),
    soundEnabled: boolean("soundEnabled").notNull().default(false),
    notificationPreferences: varchar("notificationPreferences", { length: 1000 }).notNull().default("{}"),
    quietStart: varchar("quietStart", { length: 5 }),
    quietEnd: varchar("quietEnd", { length: 5 }),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("network_push_tokens_account_idx").on(table.accountId)],
);

export const networkClubs = mysqlTable(
  "network_clubs",
  {
    id: int("id").autoincrement().primaryKey(),
    name: varchar("name", { length: 60 }).notNull(),
    description: varchar("description", { length: 500 }).notNull().default(""),
    passwordHash: varchar("passwordHash", { length: 512 }),
    createdBy: int("createdBy").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_clubs_created_idx").on(table.createdAt)],
);

export const networkClubMembers = mysqlTable(
  "network_club_members",
  {
    id: int("id").autoincrement().primaryKey(),
    clubId: int("clubId").notNull().references(() => networkClubs.id, { onDelete: "cascade" }),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", ["owner", "moderator", "member"]).notNull().default("member"),
    joinedAt: timestamp("joinedAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_club_members_pair_unique").on(table.clubId, table.accountId),
    index("network_club_members_account_idx").on(table.accountId, table.clubId),
  ],
);

export const networkClubEvents = mysqlTable(
  "network_club_events",
  {
    id: int("id").autoincrement().primaryKey(),
    clubId: int("clubId").notNull().references(() => networkClubs.id, { onDelete: "cascade" }),
    creatorId: int("creatorId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 100 }).notNull(),
    description: varchar("description", { length: 1000 }).notNull().default(""),
    location: varchar("location", { length: 180 }).notNull().default(""),
    mediaId: int("mediaId"),
    startsAt: timestamp("startsAt").notNull(),
    endsAt: timestamp("endsAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_club_events_club_idx").on(table.clubId, table.startsAt),
    index("network_club_events_media_idx").on(table.mediaId),
  ],
);

export const networkClubEventRsvps = mysqlTable(
  "network_club_event_rsvps",
  {
    id: int("id").autoincrement().primaryKey(),
    eventId: int("eventId").notNull().references(() => networkClubEvents.id, { onDelete: "cascade" }),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    status: mysqlEnum("status", ["going", "interested"]).notNull().default("going"),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [uniqueIndex("network_club_event_rsvp_unique").on(table.eventId, table.accountId), index("network_club_event_rsvp_event_idx").on(table.eventId, table.status)],
);

export const networkBetaFeedback = mysqlTable(
  "network_beta_feedback",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    category: mysqlEnum("category", ["bug", "idea", "usability", "other"]).notNull(),
    message: varchar("message", { length: 3000 }).notNull(),
    status: mysqlEnum("status", ["open", "reviewing", "resolved"]).notNull().default("open"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [index("network_beta_feedback_status_idx").on(table.status, table.createdAt), index("network_beta_feedback_account_idx").on(table.accountId, table.createdAt)],
);

export const networkAccountModerationActions = mysqlTable(
  "network_account_moderation_actions",
  {
    id: int("id").autoincrement().primaryKey(),
    targetAccountId: int("targetAccountId").references(() => networkAccounts.id, { onDelete: "set null" }),
    targetName: varchar("targetName", { length: 120 }).notNull(),
    actorAccountId: int("actorAccountId").references(() => networkAccounts.id, { onDelete: "set null" }),
    action: mysqlEnum("action", ["suspend", "freeze", "ban", "restore"]).notNull(),
    reason: varchar("reason", { length: 500 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_account_moderation_target_idx").on(table.targetAccountId, table.createdAt), index("network_account_moderation_actor_idx").on(table.actorAccountId, table.createdAt)],
);

export const networkGameScores = mysqlTable(
  "network_game_scores",
  {
    id: int("id").autoincrement().primaryKey(),
    game: varchar("game", { length: 32 }).notNull(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    bestScore: int("bestScore").notNull().default(0),
    totalPoints: int("totalPoints").notNull().default(0),
    gamesPlayed: int("gamesPlayed").notNull().default(0),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_game_scores_game_account_unique").on(table.game, table.accountId),
    index("network_game_scores_leaderboard_idx").on(table.game, table.totalPoints, table.bestScore),
  ],
);

export const networkClubChannels = mysqlTable(
  "network_club_channels",
  {
    id: int("id").autoincrement().primaryKey(),
    clubId: int("clubId").notNull().references(() => networkClubs.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 48 }).notNull(),
    kind: mysqlEnum("kind", ["text", "voice", "video"]).notNull().default("text"),
    category: varchar("category", { length: 48 }).notNull().default("Genel"),
    accessRole: mysqlEnum("accessRole", ["member", "moderator", "owner"]).notNull().default("member"),
    position: int("position").notNull().default(0),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_club_channels_club_idx").on(table.clubId, table.position)],
);

export const networkClubMessages = mysqlTable(
  "network_club_messages",
  {
    id: int("id").autoincrement().primaryKey(),
    channelId: int("channelId").notNull().references(() => networkClubChannels.id, { onDelete: "cascade" }),
    senderId: int("senderId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    body: varchar("body", { length: 2000 }).notNull(),
    isPinned: boolean("isPinned").notNull().default(false),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_club_messages_channel_idx").on(table.channelId, table.id)],
);

export const networkSharedFeeds = mysqlTable(
  "network_shared_feeds",
  {
    id: int("id").autoincrement().primaryKey(),
    ownerId: int("ownerId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    name: varchar("name", { length: 60 }).notNull(),
    description: varchar("description", { length: 240 }).notNull().default(""),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_shared_feeds_owner_idx").on(table.ownerId, table.id)],
);

export const networkSharedFeedMembers = mysqlTable(
  "network_shared_feed_members",
  {
    id: int("id").autoincrement().primaryKey(),
    feedId: int("feedId").notNull().references(() => networkSharedFeeds.id, { onDelete: "cascade" }),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    status: mysqlEnum("status", ["invited", "active"]).notNull().default("invited"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_shared_feed_member_unique").on(table.feedId, table.accountId),
    index("network_shared_feed_member_account_idx").on(table.accountId, table.status),
  ],
);

export const networkSharedFeedCategories = mysqlTable(
  "network_shared_feed_categories",
  {
    id: int("id").autoincrement().primaryKey(),
    feedId: int("feedId").notNull().references(() => networkSharedFeeds.id, { onDelete: "cascade" }),
    categoryId: int("categoryId").notNull().references(() => networkCategories.id, { onDelete: "cascade" }),
  },
  (table) => [uniqueIndex("network_shared_feed_category_unique").on(table.feedId, table.categoryId)],
);

export const networkSharedFeedActivities = mysqlTable(
  "network_shared_feed_activities",
  {
    id: int("id").autoincrement().primaryKey(),
    feedId: int("feedId").notNull().references(() => networkSharedFeeds.id, { onDelete: "cascade" }),
    creatorId: int("creatorId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    kind: mysqlEnum("kind", ["poll", "event"]).notNull(),
    title: varchar("title", { length: 120 }).notNull(),
    details: varchar("details", { length: 1000 }).notNull().default(""),
    options: varchar("options", { length: 1000 }),
    startsAt: timestamp("startsAt"),
    endsAt: timestamp("endsAt"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_shared_feed_activity_idx").on(table.feedId, table.createdAt)],
);

export const networkSharedFeedActivityResponses = mysqlTable(
  "network_shared_feed_activity_responses",
  {
    id: int("id").autoincrement().primaryKey(),
    activityId: int("activityId").notNull().references(() => networkSharedFeedActivities.id, { onDelete: "cascade" }),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    response: varchar("response", { length: 120 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("network_shared_feed_activity_response_unique").on(table.activityId, table.accountId), index("network_shared_feed_activity_response_idx").on(table.activityId)],
);

export const networkFeedPreferences = mysqlTable("network_feed_preferences", {
  accountId: int("accountId").primaryKey().references(() => networkAccounts.id, { onDelete: "cascade" }),
  mode: mysqlEnum("mode", ["recommended", "chronological"]).notNull().default("recommended"),
  updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
});

export const networkFeedCategoryPreferences = mysqlTable(
  "network_feed_category_preferences",
  {
    id: int("id").autoincrement().primaryKey(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    categoryId: int("categoryId").notNull().references(() => networkCategories.id, { onDelete: "cascade" }),
    preference: mysqlEnum("preference", ["more", "less"]).notNull(),
    expiresAt: timestamp("expiresAt").notNull(),
    updatedAt: timestamp("updatedAt").defaultNow().onUpdateNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_feed_category_preference_unique").on(table.accountId, table.categoryId),
    index("network_feed_category_preference_expiry_idx").on(table.accountId, table.expiresAt),
  ],
);

export const networkClubPrompts = mysqlTable(
  "network_club_prompts",
  {
    id: int("id").autoincrement().primaryKey(),
    clubId: int("clubId").notNull().references(() => networkClubs.id, { onDelete: "cascade" }),
    creatorId: int("creatorId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 100 }).notNull(),
    prompt: varchar("prompt", { length: 500 }).notNull(),
    startsAt: timestamp("startsAt").defaultNow().notNull(),
    endsAt: timestamp("endsAt").notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_club_prompts_club_idx").on(table.clubId, table.endsAt)],
);

export const networkClubPromptResponses = mysqlTable(
  "network_club_prompt_responses",
  {
    id: int("id").autoincrement().primaryKey(),
    promptId: int("promptId").notNull().references(() => networkClubPrompts.id, { onDelete: "cascade" }),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    body: varchar("body", { length: 1000 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_club_prompt_response_unique").on(table.promptId, table.accountId),
    index("network_club_prompt_response_prompt_idx").on(table.promptId, table.createdAt),
  ],
);

export const networkSharedBoards = mysqlTable(
  "network_shared_boards",
  {
    id: int("id").autoincrement().primaryKey(),
    scopeType: mysqlEnum("scopeType", ["club", "conversation"]).notNull(),
    scopeId: int("scopeId").notNull(),
    creatorId: int("creatorId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 80 }).notNull().default("Sonra Bak"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [uniqueIndex("network_shared_board_scope_unique").on(table.scopeType, table.scopeId)],
);

export const networkSharedBoardItems = mysqlTable(
  "network_shared_board_items",
  {
    id: int("id").autoincrement().primaryKey(),
    boardId: int("boardId").notNull().references(() => networkSharedBoards.id, { onDelete: "cascade" }),
    addedBy: int("addedBy").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    postId: int("postId").references(() => networkPosts.id, { onDelete: "set null" }),
    url: varchar("url", { length: 2048 }),
    title: varchar("title", { length: 160 }).notNull(),
    note: varchar("note", { length: 500 }).notNull().default(""),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_shared_board_items_board_idx").on(table.boardId, table.id)],
);

export const networkRoomHighlights = mysqlTable(
  "network_room_highlights",
  {
    id: int("id").autoincrement().primaryKey(),
    roomId: varchar("roomId", { length: 64 }).notNull(),
    creatorId: int("creatorId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    clubId: int("clubId").references(() => networkClubs.id, { onDelete: "set null" }),
    title: varchar("title", { length: 100 }).notNull(),
    body: varchar("body", { length: 1000 }).notNull(),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [index("network_room_highlights_room_idx").on(table.roomId, table.id)],
);

export const networkRoomHighlightMembers = mysqlTable(
  "network_room_highlight_members",
  {
    id: int("id").autoincrement().primaryKey(),
    highlightId: int("highlightId").notNull().references(() => networkRoomHighlights.id, { onDelete: "cascade" }),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
  },
  (table) => [uniqueIndex("network_room_highlight_member_unique").on(table.highlightId, table.accountId)],
);

export const networkCategories = mysqlTable("network_categories", {
  id: int("id").autoincrement().primaryKey(),
  slug: varchar("slug", { length: 64 }).notNull().unique(),
  name: varchar("name", { length: 100 }).notNull(),
  createdAt: timestamp("createdAt").defaultNow().notNull(),
});

export const networkPostCategories = mysqlTable(
  "network_post_categories",
  {
    id: int("id").autoincrement().primaryKey(),
    postId: int("postId")
      .notNull()
      .references(() => networkPosts.id, { onDelete: "cascade" }),
    categoryId: int("categoryId")
      .notNull()
      .references(() => networkCategories.id, { onDelete: "cascade" }),
  },
  (table) => [
    uniqueIndex("network_post_categories_pair_unique").on(
      table.postId,
      table.categoryId,
    ),
    index("network_post_categories_category_idx").on(table.categoryId),
  ],
);

export const networkPostViews = mysqlTable(
  "network_post_views",
  {
    id: int("id").autoincrement().primaryKey(),
    postId: int("postId")
      .notNull()
      .references(() => networkPosts.id, { onDelete: "cascade" }),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    seenCount: int("seenCount").notNull().default(0),
    lastSeenAt: timestamp("lastSeenAt").defaultNow().notNull(),
    totalDwellMs: int("totalDwellMs").notNull().default(0),
  },
  (table) => [
    uniqueIndex("network_post_views_post_account_unique").on(
      table.postId,
      table.accountId,
    ),
    index("network_post_views_account_idx").on(
      table.accountId,
      table.lastSeenAt,
    ),
  ],
);

export const networkPostInteractions = mysqlTable(
  "network_post_interactions",
  {
    id: int("id").autoincrement().primaryKey(),
    postId: int("postId")
      .notNull()
      .references(() => networkPosts.id, { onDelete: "cascade" }),
    accountId: int("accountId")
      .notNull()
      .references(() => networkAccounts.id, { onDelete: "cascade" }),
    kind: mysqlEnum("kind", [
      "like",
      "click",
      "comment",
      "share",
      "save",
      "read",
    ]).notNull(),
    dwellMs: int("dwellMs"),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_post_interactions_account_idx").on(
      table.accountId,
      table.createdAt,
    ),
    index("network_post_interactions_post_idx").on(
      table.postId,
      table.createdAt,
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

/**
 * Canlı yayın odaları (stream). Oda listesi ve yayın durumu bellekte tutulur;
 * bu tablolar kalıcı olması gerekenleri saklar: chat moderatörleri, chat
 * engelleri ve yayın günlüğü (geçmiş yayınlar).
 */
export const networkStreamChatRoles = mysqlTable(
  "network_stream_chat_roles",
  {
    id: int("id").autoincrement().primaryKey(),
    streamId: varchar("streamId", { length: 64 }).notNull(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    role: mysqlEnum("role", ["moderator"]).notNull().default("moderator"),
    grantedBy: int("grantedBy").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_stream_chat_roles_unique").on(table.streamId, table.accountId),
    index("network_stream_chat_roles_stream_idx").on(table.streamId),
  ],
);

export const networkStreamChatBans = mysqlTable(
  "network_stream_chat_bans",
  {
    id: int("id").autoincrement().primaryKey(),
    streamId: varchar("streamId", { length: 64 }).notNull(),
    accountId: int("accountId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    /** "chat": yazma yasağı · "view": yayına da giremez */
    scope: mysqlEnum("scope", ["chat", "view"]).notNull().default("chat"),
    bannedBy: int("bannedBy").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    reason: varchar("reason", { length: 200 }),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    uniqueIndex("network_stream_chat_bans_unique").on(table.streamId, table.accountId),
    index("network_stream_chat_bans_stream_idx").on(table.streamId),
  ],
);

export const networkStreams = mysqlTable(
  "network_streams",
  {
    id: int("id").autoincrement().primaryKey(),
    /** Çalışma zamanındaki oda kimliği (bellekte); yeniden başlatmada boşalır. */
    roomId: varchar("roomId", { length: 64 }).notNull(),
    hostId: int("hostId").notNull().references(() => networkAccounts.id, { onDelete: "cascade" }),
    title: varchar("title", { length: 120 }).notNull(),
    category: varchar("category", { length: 48 }).notNull().default("Sohbet"),
    hasVideo: boolean("hasVideo").notNull().default(true),
    hasScreenShare: boolean("hasScreenShare").notNull().default(false),
    endedAt: timestamp("endedAt"),
    peakViewers: int("peakViewers").notNull().default(0),
    chatMessages: int("chatMessages").notNull().default(0),
    createdAt: timestamp("createdAt").defaultNow().notNull(),
  },
  (table) => [
    index("network_streams_host_idx").on(table.hostId, table.createdAt),
    uniqueIndex("network_streams_room_unique").on(table.roomId),
  ],
);
export type NetworkStream = typeof networkStreams.$inferSelect;
