CREATE TABLE `network_accounts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`email` varchar(320),
	`username` varchar(64),
	`passwordHash` varchar(512) NOT NULL,
	`displayName` varchar(120) NOT NULL,
	`badge` varchar(64) NOT NULL DEFAULT '',
	`bio` text NOT NULL,
	`avatarId` int,
	`coverId` int,
	`theme` enum('light','dark') NOT NULL DEFAULT 'light',
	`profileVisibility` enum('public','private') NOT NULL DEFAULT 'public',
	`messagePrivacy` enum('members','followers') NOT NULL DEFAULT 'members',
	`role` enum('member','admin','owner') NOT NULL DEFAULT 'member',
	`emailVerified` boolean NOT NULL DEFAULT false,
	`disabled` boolean NOT NULL DEFAULT false,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_accounts_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_accounts_email_unique` UNIQUE(`email`),
	CONSTRAINT `network_accounts_username_unique` UNIQUE(`username`)
);
--> statement-breakpoint
CREATE TABLE `network_blocks` (
	`id` int AUTO_INCREMENT NOT NULL,
	`blockerId` int NOT NULL,
	`blockedId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_blocks_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_blocks_pair_unique` UNIQUE(`blockerId`,`blockedId`)
);
--> statement-breakpoint
CREATE TABLE `network_bootstrap` (
	`id` int NOT NULL,
	`adminId` int,
	`initializedAt` timestamp,
	CONSTRAINT `network_bootstrap_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_conversations` (
	`id` int AUTO_INCREMENT NOT NULL,
	`userOneId` int NOT NULL,
	`userTwoId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_conversations_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_conversations_pair_unique` UNIQUE(`userOneId`,`userTwoId`)
);
--> statement-breakpoint
CREATE TABLE `network_email_tokens` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`kind` enum('verify','reset') NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`usedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_email_tokens_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_email_tokens_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
CREATE TABLE `network_entitlements` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`kind` enum('premium') NOT NULL,
	`source` enum('owner','admin','purchase') NOT NULL,
	`expiresAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_entitlements_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_entitlements_account_kind_unique` UNIQUE(`accountId`,`kind`)
);
--> statement-breakpoint
CREATE TABLE `network_follows` (
	`id` int AUTO_INCREMENT NOT NULL,
	`followerId` int NOT NULL,
	`followingId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_follows_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_follows_pair_unique` UNIQUE(`followerId`,`followingId`)
);
--> statement-breakpoint
CREATE TABLE `network_invites` (
	`id` int AUTO_INCREMENT NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`createdBy` int NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`usedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_invites_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_invites_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
CREATE TABLE `network_likes` (
	`id` int AUTO_INCREMENT NOT NULL,
	`postId` int NOT NULL,
	`accountId` int NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_likes_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_likes_post_account_unique` UNIQUE(`postId`,`accountId`)
);
--> statement-breakpoint
CREATE TABLE `network_media` (
	`id` int AUTO_INCREMENT NOT NULL,
	`ownerId` int NOT NULL,
	`purpose` enum('post','avatar','cover') NOT NULL,
	`mimeType` varchar(64) NOT NULL,
	`byteSize` int NOT NULL,
	`width` int NOT NULL,
	`height` int NOT NULL,
	`storageKey` varchar(255) NOT NULL,
	`objectKey` varchar(128) NOT NULL,
	`nonce` varchar(64) NOT NULL,
	`authTag` varchar(64) NOT NULL,
	`deletedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_media_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_media_storageKey_unique` UNIQUE(`storageKey`)
);
--> statement-breakpoint
CREATE TABLE `network_messages` (
	`id` int AUTO_INCREMENT NOT NULL,
	`conversationId` int NOT NULL,
	`senderId` int NOT NULL,
	`body` text NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_messages_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_posts` (
	`id` int AUTO_INCREMENT NOT NULL,
	`authorId` int NOT NULL,
	`body` text NOT NULL,
	`mediaId` int,
	`visibility` enum('public','followers','private') NOT NULL DEFAULT 'public',
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`deletedAt` timestamp,
	CONSTRAINT `network_posts_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_reports` (
	`id` int AUTO_INCREMENT NOT NULL,
	`reporterId` int NOT NULL,
	`userId` int,
	`postId` int,
	`reason` varchar(160) NOT NULL,
	`details` text,
	`status` enum('open','resolved') NOT NULL DEFAULT 'open',
	`resolvedBy` int,
	`resolvedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_reports_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_sessions` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`tokenHash` varchar(64) NOT NULL,
	`expiresAt` timestamp NOT NULL,
	`revokedAt` timestamp,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_sessions_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_sessions_tokenHash_unique` UNIQUE(`tokenHash`)
);
--> statement-breakpoint
ALTER TABLE `network_blocks` ADD CONSTRAINT `network_blocks_blockerId_network_accounts_id_fk` FOREIGN KEY (`blockerId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_blocks` ADD CONSTRAINT `network_blocks_blockedId_network_accounts_id_fk` FOREIGN KEY (`blockedId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_conversations` ADD CONSTRAINT `network_conversations_userOneId_network_accounts_id_fk` FOREIGN KEY (`userOneId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_conversations` ADD CONSTRAINT `network_conversations_userTwoId_network_accounts_id_fk` FOREIGN KEY (`userTwoId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_email_tokens` ADD CONSTRAINT `network_email_tokens_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_entitlements` ADD CONSTRAINT `network_entitlements_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_follows` ADD CONSTRAINT `network_follows_followerId_network_accounts_id_fk` FOREIGN KEY (`followerId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_follows` ADD CONSTRAINT `network_follows_followingId_network_accounts_id_fk` FOREIGN KEY (`followingId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_invites` ADD CONSTRAINT `network_invites_createdBy_network_accounts_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_likes` ADD CONSTRAINT `network_likes_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_likes` ADD CONSTRAINT `network_likes_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_media` ADD CONSTRAINT `network_media_ownerId_network_accounts_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_messages` ADD CONSTRAINT `network_messages_conversationId_network_conversations_id_fk` FOREIGN KEY (`conversationId`) REFERENCES `network_conversations`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_messages` ADD CONSTRAINT `network_messages_senderId_network_accounts_id_fk` FOREIGN KEY (`senderId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_posts` ADD CONSTRAINT `network_posts_authorId_network_accounts_id_fk` FOREIGN KEY (`authorId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_reports` ADD CONSTRAINT `network_reports_reporterId_network_accounts_id_fk` FOREIGN KEY (`reporterId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_reports` ADD CONSTRAINT `network_reports_userId_network_accounts_id_fk` FOREIGN KEY (`userId`) REFERENCES `network_accounts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_reports` ADD CONSTRAINT `network_reports_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE set null ON UPDATE no action;--> statement-breakpoint
ALTER TABLE `network_sessions` ADD CONSTRAINT `network_sessions_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;--> statement-breakpoint
CREATE INDEX `network_accounts_display_name_idx` ON `network_accounts` (`displayName`);--> statement-breakpoint
CREATE INDEX `network_conversations_user_two_idx` ON `network_conversations` (`userTwoId`);--> statement-breakpoint
CREATE INDEX `network_email_tokens_account_kind_idx` ON `network_email_tokens` (`accountId`,`kind`);--> statement-breakpoint
CREATE INDEX `network_follows_following_idx` ON `network_follows` (`followingId`);--> statement-breakpoint
CREATE INDEX `network_invites_active_idx` ON `network_invites` (`expiresAt`,`usedAt`);--> statement-breakpoint
CREATE INDEX `network_likes_post_idx` ON `network_likes` (`postId`);--> statement-breakpoint
CREATE INDEX `network_media_owner_idx` ON `network_media` (`ownerId`,`deletedAt`);--> statement-breakpoint
CREATE INDEX `network_messages_conversation_idx` ON `network_messages` (`conversationId`,`id`);--> statement-breakpoint
CREATE INDEX `network_posts_feed_idx` ON `network_posts` (`createdAt`,`deletedAt`,`authorId`);--> statement-breakpoint
CREATE INDEX `network_reports_status_idx` ON `network_reports` (`status`,`createdAt`);--> statement-breakpoint
CREATE INDEX `network_sessions_account_idx` ON `network_sessions` (`accountId`,`expiresAt`);
