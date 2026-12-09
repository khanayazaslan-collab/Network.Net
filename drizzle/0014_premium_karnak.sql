CREATE TABLE `network_account_moderation_actions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`targetAccountId` int,
	`targetName` varchar(120) NOT NULL,
	`actorAccountId` int,
	`action` enum('suspend','freeze','ban','restore') NOT NULL,
	`reason` varchar(500) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_account_moderation_actions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_beta_feedback` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`category` enum('bug','idea','usability','other') NOT NULL,
	`message` varchar(3000) NOT NULL,
	`status` enum('open','reviewing','resolved') NOT NULL DEFAULT 'open',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_beta_feedback_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name` varchar(100) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `network_club_channels` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clubId` int NOT NULL,
	`name` varchar(48) NOT NULL,
	`kind` enum('text','voice','video') NOT NULL DEFAULT 'text',
	`category` varchar(48) NOT NULL DEFAULT 'Genel',
	`accessRole` enum('member','moderator','owner') NOT NULL DEFAULT 'member',
	`position` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_channels_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_club_event_rsvps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`eventId` int NOT NULL,
	`accountId` int NOT NULL,
	`status` enum('going','interested') NOT NULL DEFAULT 'going',
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_club_event_rsvps_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_club_event_rsvp_unique` UNIQUE(`eventId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_club_events` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clubId` int NOT NULL,
	`creatorId` int NOT NULL,
	`title` varchar(100) NOT NULL,
	`description` varchar(1000) NOT NULL DEFAULT '',
	`location` varchar(180) NOT NULL DEFAULT '',
	`mediaId` int,
	`startsAt` timestamp NOT NULL,
	`endsAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_events_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_club_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clubId` int NOT NULL,
	`accountId` int NOT NULL,
	`role` enum('owner','moderator','member') NOT NULL DEFAULT 'member',
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_club_members_pair_unique` UNIQUE(`clubId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_club_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`channelId` int NOT NULL,
	`senderId` int NOT NULL,
	`body` varchar(2000) NOT NULL,
	`isPinned` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_club_prompt_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`promptId` int NOT NULL,
	`accountId` int NOT NULL,
	`body` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_prompt_responses_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_club_prompt_response_unique` UNIQUE(`promptId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_club_prompts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clubId` int NOT NULL,
	`creatorId` int NOT NULL,
	`title` varchar(100) NOT NULL,
	`prompt` varchar(500) NOT NULL,
	`startsAt` timestamp NOT NULL DEFAULT (now()),
	`endsAt` timestamp NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_prompts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_clubs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(60) NOT NULL,
	`description` varchar(500) NOT NULL DEFAULT '',
	`passwordHash` varchar(512),
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_clubs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_comments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`authorId` int NOT NULL,
	`body` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`deletedAt` timestamp,
	CONSTRAINT `network_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_feed_category_preferences` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`categoryId` int NOT NULL,
	`preference` enum('more','less') NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_feed_category_preferences_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_feed_category_preference_unique` UNIQUE(`accountId`,`categoryId`)
);
--> statement-breakpoint
CREATE TABLE `network_feed_preferences` (
	`accountId` int NOT NULL,
	`mode` enum('recommended','chronological') NOT NULL DEFAULT 'recommended',
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_feed_preferences_accountId` PRIMARY KEY(`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_game_scores` (
	`id` int AUTO_INCREMENT NOT NULL,
	`game` varchar(32) NOT NULL,
	`accountId` int NOT NULL,
	`bestScore` int NOT NULL DEFAULT 0,
	`totalPoints` int NOT NULL DEFAULT 0,
	`gamesPlayed` int NOT NULL DEFAULT 0,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_game_scores_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_game_scores_game_account_unique` UNIQUE(`game`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_notifications` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`actorId` int,
	`kind` enum('message','like','comment','follow','call','update','event') NOT NULL,
	`entityId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`readAt` timestamp,
	CONSTRAINT `network_notifications_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_post_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `network_post_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_post_categories_pair_unique` UNIQUE(`postId`,`categoryId`)
);
--> statement-breakpoint
CREATE TABLE `network_post_interactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`accountId` int NOT NULL,
	`kind` enum('like','click','comment','share','save','read') NOT NULL,
	`dwellMs` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_post_interactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_post_views` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`accountId` int NOT NULL,
	`seenCount` int NOT NULL DEFAULT 0,
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	`totalDwellMs` int NOT NULL DEFAULT 0,
	CONSTRAINT `network_post_views_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_post_views_post_account_unique` UNIQUE(`postId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_premium_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`checkoutId` varchar(64) NOT NULL,
	`checkoutToken` varchar(128),
	`checkoutFormContent` longtext,
	`subscriptionReferenceCode` varchar(128),
	`premiumTier` enum('netter','networker','netrunner') NOT NULL,
	`period` enum('monthly','yearly') NOT NULL,
	`status` enum('pending','active','failed','canceled','unpaid') NOT NULL DEFAULT 'pending',
	`expiresAt` timestamp,
	`lastWebhookAt` varchar(32),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_premium_payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_premium_payments_checkoutId_unique` UNIQUE(`checkoutId`),
	CONSTRAINT `network_premium_payments_checkoutToken_unique` UNIQUE(`checkoutToken`),
	CONSTRAINT `network_premium_payments_subscriptionReferenceCode_unique` UNIQUE(`subscriptionReferenceCode`)
);
--> statement-breakpoint
CREATE TABLE `network_push_tokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`token` varchar(255) NOT NULL,
	`platform` enum('ios','android') NOT NULL,
	`soundEnabled` boolean NOT NULL DEFAULT false,
	`notificationPreferences` varchar(1000) NOT NULL DEFAULT '{}',
	`quietStart` varchar(5),
	`quietEnd` varchar(5),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_push_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_push_tokens_token_unique` UNIQUE(`token`)
);
--> statement-breakpoint
CREATE TABLE `network_room_highlight_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`highlightId` int NOT NULL,
	`accountId` int NOT NULL,
	CONSTRAINT `network_room_highlight_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_room_highlight_member_unique` UNIQUE(`highlightId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_room_highlights` (
	`id` int AUTO_INCREMENT NOT NULL,
	`roomId` varchar(64) NOT NULL,
	`creatorId` int NOT NULL,
	`clubId` int,
	`title` varchar(100) NOT NULL,
	`body` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_room_highlights_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_board_items` (
	`id` int AUTO_INCREMENT NOT NULL,
	`boardId` int NOT NULL,
	`addedBy` int NOT NULL,
	`postId` int,
	`url` varchar(2048),
	`title` varchar(160) NOT NULL,
	`note` varchar(500) NOT NULL DEFAULT '',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_board_items_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_boards` (
	`id` int AUTO_INCREMENT NOT NULL,
	`scopeType` enum('club','conversation') NOT NULL,
	`scopeId` int NOT NULL,
	`creatorId` int NOT NULL,
	`title` varchar(80) NOT NULL DEFAULT 'Sonra Bak',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_boards_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_board_scope_unique` UNIQUE(`scopeType`,`scopeId`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_feed_activities` (
	`id` int AUTO_INCREMENT NOT NULL,
	`feedId` int NOT NULL,
	`creatorId` int NOT NULL,
	`kind` enum('poll','event') NOT NULL,
	`title` varchar(120) NOT NULL,
	`details` varchar(1000) NOT NULL DEFAULT '',
	`options` varchar(1000),
	`startsAt` timestamp,
	`endsAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feed_activities_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_feed_activity_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`activityId` int NOT NULL,
	`accountId` int NOT NULL,
	`response` varchar(120) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feed_activity_responses_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_feed_activity_response_unique` UNIQUE(`activityId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_feed_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`feedId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `network_shared_feed_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_feed_category_unique` UNIQUE(`feedId`,`categoryId`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_feed_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`feedId` int NOT NULL,
	`accountId` int NOT NULL,
	`status` enum('invited','active') NOT NULL DEFAULT 'invited',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feed_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_feed_member_unique` UNIQUE(`feedId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_shared_feeds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`name` varchar(60) NOT NULL,
	`description` varchar(240) NOT NULL DEFAULT '',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feeds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_stream_chat_bans` (
	`id` int AUTO_INCREMENT NOT NULL,
	`streamId` varchar(64) NOT NULL,
	`accountId` int NOT NULL,
	`scope` enum('chat','view') NOT NULL DEFAULT 'chat',
	`bannedBy` int NOT NULL,
	`reason` varchar(200),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_stream_chat_bans_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_stream_chat_bans_unique` UNIQUE(`streamId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_stream_chat_roles` (
	`id` int AUTO_INCREMENT NOT NULL,
	`streamId` varchar(64) NOT NULL,
	`accountId` int NOT NULL,
	`role` enum('moderator') NOT NULL DEFAULT 'moderator',
	`grantedBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_stream_chat_roles_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_stream_chat_roles_unique` UNIQUE(`streamId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_streams` (
	`id` int AUTO_INCREMENT NOT NULL,
	`roomId` varchar(64) NOT NULL,
	`hostId` int NOT NULL,
	`title` varchar(120) NOT NULL,
	`category` varchar(48) NOT NULL DEFAULT 'Sohbet',
	`hasVideo` boolean NOT NULL DEFAULT true,
	`hasScreenShare` boolean NOT NULL DEFAULT false,
	`endedAt` timestamp,
	`peakViewers` int NOT NULL DEFAULT 0,
	`chatMessages` int NOT NULL DEFAULT 0,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_streams_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_streams_room_unique` UNIQUE(`roomId`)
);
--> statement-breakpoint
ALTER TABLE `network_entitlements` ADD `tier` enum('netter','networker','netrunner') DEFAULT 'netter' NOT NULL;--> statement-breakpoint
ALTER TABLE `network_account_moderation_actions` ADD CONSTRAINT `network_account_moderation_actions_targetAccountId_network_accounts_id_fk` FOREIGN KEY (`targetAccountId`) REFERENCES `network_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_account_moderation_actions` ADD CONSTRAINT `network_account_moderation_actions_actorAccountId_network_accounts_id_fk` FOREIGN KEY (`actorAccountId`) REFERENCES `network_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_beta_feedback` ADD CONSTRAINT `network_beta_feedback_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_channels` ADD CONSTRAINT `network_club_channels_clubId_network_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_event_rsvps` ADD CONSTRAINT `network_club_event_rsvps_eventId_network_club_events_id_fk` FOREIGN KEY (`eventId`) REFERENCES `network_club_events`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_event_rsvps` ADD CONSTRAINT `network_club_event_rsvps_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_events` ADD CONSTRAINT `network_club_events_clubId_network_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_events` ADD CONSTRAINT `network_club_events_creatorId_network_accounts_id_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_members` ADD CONSTRAINT `network_club_members_clubId_network_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_members` ADD CONSTRAINT `network_club_members_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_messages` ADD CONSTRAINT `network_club_messages_channelId_network_club_channels_id_fk` FOREIGN KEY (`channelId`) REFERENCES `network_club_channels`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_messages` ADD CONSTRAINT `network_club_messages_senderId_network_accounts_id_fk` FOREIGN KEY (`senderId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_prompt_responses` ADD CONSTRAINT `network_club_prompt_responses_promptId_network_club_prompts_id_fk` FOREIGN KEY (`promptId`) REFERENCES `network_club_prompts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_prompt_responses` ADD CONSTRAINT `network_club_prompt_responses_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_prompts` ADD CONSTRAINT `network_club_prompts_clubId_network_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_club_prompts` ADD CONSTRAINT `network_club_prompts_creatorId_network_accounts_id_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_clubs` ADD CONSTRAINT `network_clubs_createdBy_network_accounts_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_comments` ADD CONSTRAINT `network_comments_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_comments` ADD CONSTRAINT `network_comments_authorId_network_accounts_id_fk` FOREIGN KEY (`authorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_feed_category_preferences` ADD CONSTRAINT `network_feed_category_preferences_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_feed_category_preferences` ADD CONSTRAINT `network_feed_category_preferences_categoryId_network_categories_id_fk` FOREIGN KEY (`categoryId`) REFERENCES `network_categories`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_feed_preferences` ADD CONSTRAINT `network_feed_preferences_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_game_scores` ADD CONSTRAINT `network_game_scores_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_notifications` ADD CONSTRAINT `network_notifications_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_notifications` ADD CONSTRAINT `network_notifications_actorId_network_accounts_id_fk` FOREIGN KEY (`actorId`) REFERENCES `network_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_post_categories` ADD CONSTRAINT `network_post_categories_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_post_categories` ADD CONSTRAINT `network_post_categories_categoryId_network_categories_id_fk` FOREIGN KEY (`categoryId`) REFERENCES `network_categories`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_post_interactions` ADD CONSTRAINT `network_post_interactions_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_post_interactions` ADD CONSTRAINT `network_post_interactions_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_post_views` ADD CONSTRAINT `network_post_views_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_post_views` ADD CONSTRAINT `network_post_views_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_premium_payments` ADD CONSTRAINT `network_premium_payments_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_push_tokens` ADD CONSTRAINT `network_push_tokens_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_room_highlight_members` ADD CONSTRAINT `network_room_highlight_members_highlightId_network_room_highlights_id_fk` FOREIGN KEY (`highlightId`) REFERENCES `network_room_highlights`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_room_highlight_members` ADD CONSTRAINT `network_room_highlight_members_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_room_highlights` ADD CONSTRAINT `network_room_highlights_creatorId_network_accounts_id_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_room_highlights` ADD CONSTRAINT `network_room_highlights_clubId_network_clubs_id_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_board_items` ADD CONSTRAINT `network_shared_board_items_boardId_network_shared_boards_id_fk` FOREIGN KEY (`boardId`) REFERENCES `network_shared_boards`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_board_items` ADD CONSTRAINT `network_shared_board_items_addedBy_network_accounts_id_fk` FOREIGN KEY (`addedBy`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_board_items` ADD CONSTRAINT `network_shared_board_items_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_boards` ADD CONSTRAINT `network_shared_boards_creatorId_network_accounts_id_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_activities` ADD CONSTRAINT `network_shared_feed_activities_feedId_network_shared_feeds_id_fk` FOREIGN KEY (`feedId`) REFERENCES `network_shared_feeds`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_activities` ADD CONSTRAINT `network_shared_feed_activities_creatorId_network_accounts_id_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_activity_responses` ADD CONSTRAINT `network_shared_feed_activity_responses_activityId_network_shared_feed_activities_id_fk` FOREIGN KEY (`activityId`) REFERENCES `network_shared_feed_activities`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_activity_responses` ADD CONSTRAINT `network_shared_feed_activity_responses_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_categories` ADD CONSTRAINT `network_shared_feed_categories_feedId_network_shared_feeds_id_fk` FOREIGN KEY (`feedId`) REFERENCES `network_shared_feeds`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_categories` ADD CONSTRAINT `network_shared_feed_categories_categoryId_network_categories_id_fk` FOREIGN KEY (`categoryId`) REFERENCES `network_categories`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_members` ADD CONSTRAINT `network_shared_feed_members_feedId_network_shared_feeds_id_fk` FOREIGN KEY (`feedId`) REFERENCES `network_shared_feeds`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feed_members` ADD CONSTRAINT `network_shared_feed_members_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_shared_feeds` ADD CONSTRAINT `network_shared_feeds_ownerId_network_accounts_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_stream_chat_bans` ADD CONSTRAINT `network_stream_chat_bans_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_stream_chat_bans` ADD CONSTRAINT `network_stream_chat_bans_bannedBy_network_accounts_id_fk` FOREIGN KEY (`bannedBy`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_stream_chat_roles` ADD CONSTRAINT `network_stream_chat_roles_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_stream_chat_roles` ADD CONSTRAINT `network_stream_chat_roles_grantedBy_network_accounts_id_fk` FOREIGN KEY (`grantedBy`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_streams` ADD CONSTRAINT `network_streams_hostId_network_accounts_id_fk` FOREIGN KEY (`hostId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `network_account_moderation_target_idx` ON `network_account_moderation_actions` (`targetAccountId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_account_moderation_actor_idx` ON `network_account_moderation_actions` (`actorAccountId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_beta_feedback_status_idx` ON `network_beta_feedback` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_beta_feedback_account_idx` ON `network_beta_feedback` (`accountId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_club_channels_club_idx` ON `network_club_channels` (`clubId`,`position`);--> statement-breakpoint
CREATE INDEX `network_club_event_rsvp_event_idx` ON `network_club_event_rsvps` (`eventId`,`status`);--> statement-breakpoint
CREATE INDEX `network_club_events_club_idx` ON `network_club_events` (`clubId`,`startsAt`);--> statement-breakpoint
CREATE INDEX `network_club_events_media_idx` ON `network_club_events` (`mediaId`);--> statement-breakpoint
CREATE INDEX `network_club_members_account_idx` ON `network_club_members` (`accountId`,`clubId`);--> statement-breakpoint
CREATE INDEX `network_club_messages_channel_idx` ON `network_club_messages` (`channelId`,`id`);--> statement-breakpoint
CREATE INDEX `network_club_prompt_response_prompt_idx` ON `network_club_prompt_responses` (`promptId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_club_prompts_club_idx` ON `network_club_prompts` (`clubId`,`endsAt`);--> statement-breakpoint
CREATE INDEX `network_clubs_created_idx` ON `network_clubs` (`createdAt`);--> statement-breakpoint
CREATE INDEX `network_comments_post_idx` ON `network_comments` (`postId`,`id`);--> statement-breakpoint
CREATE INDEX `network_feed_category_preference_expiry_idx` ON `network_feed_category_preferences` (`accountId`,`expiresAt`);--> statement-breakpoint
CREATE INDEX `network_game_scores_leaderboard_idx` ON `network_game_scores` (`game`,`totalPoints`,`bestScore`);--> statement-breakpoint
CREATE INDEX `network_notifications_account_idx` ON `network_notifications` (`accountId`,`readAt`,`id`);--> statement-breakpoint
CREATE INDEX `network_post_categories_category_idx` ON `network_post_categories` (`categoryId`);--> statement-breakpoint
CREATE INDEX `network_post_interactions_account_idx` ON `network_post_interactions` (`accountId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_post_interactions_post_idx` ON `network_post_interactions` (`postId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_post_views_account_idx` ON `network_post_views` (`accountId`,`lastSeenAt`);--> statement-breakpoint
CREATE INDEX `network_premium_payments_account_idx` ON `network_premium_payments` (`accountId`);--> statement-breakpoint
CREATE INDEX `network_push_tokens_account_idx` ON `network_push_tokens` (`accountId`);--> statement-breakpoint
CREATE INDEX `network_room_highlights_room_idx` ON `network_room_highlights` (`roomId`,`id`);--> statement-breakpoint
CREATE INDEX `network_shared_board_items_board_idx` ON `network_shared_board_items` (`boardId`,`id`);--> statement-breakpoint
CREATE INDEX `network_shared_feed_activity_idx` ON `network_shared_feed_activities` (`feedId`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_shared_feed_activity_response_idx` ON `network_shared_feed_activity_responses` (`activityId`);--> statement-breakpoint
CREATE INDEX `network_shared_feed_member_account_idx` ON `network_shared_feed_members` (`accountId`,`status`);--> statement-breakpoint
CREATE INDEX `network_shared_feeds_owner_idx` ON `network_shared_feeds` (`ownerId`,`id`);--> statement-breakpoint
CREATE INDEX `network_stream_chat_bans_stream_idx` ON `network_stream_chat_bans` (`streamId`);--> statement-breakpoint
CREATE INDEX `network_stream_chat_roles_stream_idx` ON `network_stream_chat_roles` (`streamId`);--> statement-breakpoint
CREATE INDEX `network_streams_host_idx` ON `network_streams` (`hostId`,`createdAt`);