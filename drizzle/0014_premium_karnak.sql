CREATE TABLE IF NOT EXISTS `network_account_moderation_actions` (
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
CREATE TABLE IF NOT EXISTS `network_beta_feedback` (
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
CREATE TABLE IF NOT EXISTS `network_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`slug` varchar(64) NOT NULL,
	`name` varchar(100) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_club_channels` (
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
CREATE TABLE IF NOT EXISTS `network_club_event_rsvps` (
	`id` int AUTO_INCREMENT NOT NULL,
	`eventId` int NOT NULL,
	`accountId` int NOT NULL,
	`status` enum('going','interested') NOT NULL DEFAULT 'going',
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_club_event_rsvps_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_club_event_rsvp_unique` UNIQUE(`eventId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_club_events` (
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
CREATE TABLE IF NOT EXISTS `network_club_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`clubId` int NOT NULL,
	`accountId` int NOT NULL,
	`role` enum('owner','moderator','member') NOT NULL DEFAULT 'member',
	`joinedAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_club_members_pair_unique` UNIQUE(`clubId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_club_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`channelId` int NOT NULL,
	`senderId` int NOT NULL,
	`body` varchar(2000) NOT NULL,
	`isPinned` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_club_prompt_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`promptId` int NOT NULL,
	`accountId` int NOT NULL,
	`body` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_club_prompt_responses_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_club_prompt_response_unique` UNIQUE(`promptId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_club_prompts` (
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
CREATE TABLE IF NOT EXISTS `network_clubs` (
	`id` int AUTO_INCREMENT NOT NULL,
	`name` varchar(60) NOT NULL,
	`description` varchar(500) NOT NULL DEFAULT '',
	`passwordHash` varchar(512),
	`createdBy` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_clubs_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_comments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`authorId` int NOT NULL,
	`body` varchar(1000) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`deletedAt` timestamp,
	CONSTRAINT `network_comments_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_feed_category_preferences` (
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
CREATE TABLE IF NOT EXISTS `network_feed_preferences` (
	`accountId` int NOT NULL,
	`mode` enum('recommended','chronological') NOT NULL DEFAULT 'recommended',
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_feed_preferences_accountId` PRIMARY KEY(`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_game_scores` (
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
CREATE TABLE IF NOT EXISTS `network_notifications` (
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
CREATE TABLE IF NOT EXISTS `network_post_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `network_post_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_post_categories_pair_unique` UNIQUE(`postId`,`categoryId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_post_interactions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`accountId` int NOT NULL,
	`kind` enum('like','click','comment','share','save','read') NOT NULL,
	`dwellMs` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_post_interactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_post_views` (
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
CREATE TABLE IF NOT EXISTS `network_premium_payments` (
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
CREATE TABLE IF NOT EXISTS `network_push_tokens` (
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
CREATE TABLE IF NOT EXISTS `network_room_highlight_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`highlightId` int NOT NULL,
	`accountId` int NOT NULL,
	CONSTRAINT `network_room_highlight_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_room_highlight_member_unique` UNIQUE(`highlightId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_room_highlights` (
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
CREATE TABLE IF NOT EXISTS `network_shared_board_items` (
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
CREATE TABLE IF NOT EXISTS `network_shared_boards` (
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
CREATE TABLE IF NOT EXISTS `network_shared_feed_activities` (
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
CREATE TABLE IF NOT EXISTS `network_shared_feed_activity_responses` (
	`id` int AUTO_INCREMENT NOT NULL,
	`activityId` int NOT NULL,
	`accountId` int NOT NULL,
	`response` varchar(120) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feed_activity_responses_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_feed_activity_response_unique` UNIQUE(`activityId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_shared_feed_categories` (
	`id` int AUTO_INCREMENT NOT NULL,
	`feedId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `network_shared_feed_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_feed_category_unique` UNIQUE(`feedId`,`categoryId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_shared_feed_members` (
	`id` int AUTO_INCREMENT NOT NULL,
	`feedId` int NOT NULL,
	`accountId` int NOT NULL,
	`status` enum('invited','active') NOT NULL DEFAULT 'invited',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feed_members_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_shared_feed_member_unique` UNIQUE(`feedId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_shared_feeds` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`name` varchar(60) NOT NULL,
	`description` varchar(240) NOT NULL DEFAULT '',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_shared_feeds_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_stream_chat_bans` (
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
CREATE TABLE IF NOT EXISTS `network_stream_chat_roles` (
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
CREATE TABLE IF NOT EXISTS `network_streams` (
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
