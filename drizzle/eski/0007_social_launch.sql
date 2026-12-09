CREATE TABLE `network_comments` (
  `id` int NOT NULL AUTO_INCREMENT,
  `postId` int NOT NULL,
  `authorId` int NOT NULL,
  `body` varchar(1000) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `deletedAt` timestamp NULL,
  CONSTRAINT `network_comments_id` PRIMARY KEY(`id`),
  INDEX `network_comments_post_idx` (`postId`,`id`),
  CONSTRAINT `network_comments_post_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_comments_author_fk` FOREIGN KEY (`authorId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_notifications` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `actorId` int NULL,
  `kind` enum('message','like','comment','follow','call') NOT NULL,
  `entityId` int NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `readAt` timestamp NULL,
  CONSTRAINT `network_notifications_id` PRIMARY KEY(`id`),
  INDEX `network_notifications_account_idx` (`accountId`,`readAt`,`id`),
  CONSTRAINT `network_notifications_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_notifications_actor_fk` FOREIGN KEY (`actorId`) REFERENCES `network_accounts`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `network_push_tokens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `token` varchar(255) NOT NULL,
  `platform` enum('ios','android') NOT NULL,
  `soundEnabled` boolean NOT NULL DEFAULT false,
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `network_push_tokens_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_push_tokens_token_unique` UNIQUE(`token`),
  INDEX `network_push_tokens_account_idx` (`accountId`),
  CONSTRAINT `network_push_tokens_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_clubs` (
  `id` int NOT NULL AUTO_INCREMENT,
  `name` varchar(60) NOT NULL,
  `description` varchar(500) NOT NULL DEFAULT '',
  `createdBy` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_clubs_id` PRIMARY KEY(`id`),
  INDEX `network_clubs_created_idx` (`createdAt`),
  CONSTRAINT `network_clubs_creator_fk` FOREIGN KEY (`createdBy`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_club_members` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clubId` int NOT NULL,
  `accountId` int NOT NULL,
  `role` enum('owner','moderator','member') NOT NULL DEFAULT 'member',
  `joinedAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_club_members_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_club_members_pair_unique` UNIQUE(`clubId`,`accountId`),
  INDEX `network_club_members_account_idx` (`accountId`,`clubId`),
  CONSTRAINT `network_club_members_club_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_club_members_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_club_channels` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clubId` int NOT NULL,
  `name` varchar(48) NOT NULL,
  `kind` enum('text','voice') NOT NULL DEFAULT 'text',
  `position` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_club_channels_id` PRIMARY KEY(`id`),
  INDEX `network_club_channels_club_idx` (`clubId`,`position`),
  CONSTRAINT `network_club_channels_club_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_club_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `channelId` int NOT NULL,
  `senderId` int NOT NULL,
  `body` varchar(2000) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_club_messages_id` PRIMARY KEY(`id`),
  INDEX `network_club_messages_channel_idx` (`channelId`,`id`),
  CONSTRAINT `network_club_messages_channel_fk` FOREIGN KEY (`channelId`) REFERENCES `network_club_channels`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_club_messages_sender_fk` FOREIGN KEY (`senderId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
