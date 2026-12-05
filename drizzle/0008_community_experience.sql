ALTER TABLE `network_notifications`
  MODIFY COLUMN `kind` enum('message','like','comment','follow','call','update') NOT NULL;
--> statement-breakpoint
CREATE TABLE `network_shared_feeds` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ownerId` int NOT NULL,
  `name` varchar(60) NOT NULL,
  `description` varchar(240) NOT NULL DEFAULT '',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_shared_feeds_id` PRIMARY KEY(`id`),
  INDEX `network_shared_feeds_owner_idx` (`ownerId`,`id`),
  CONSTRAINT `network_shared_feeds_owner_fk` FOREIGN KEY (`ownerId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_shared_feed_members` (
  `id` int NOT NULL AUTO_INCREMENT,
  `feedId` int NOT NULL,
  `accountId` int NOT NULL,
  `status` enum('invited','active') NOT NULL DEFAULT 'invited',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_shared_feed_members_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_shared_feed_member_unique` UNIQUE(`feedId`,`accountId`),
  INDEX `network_shared_feed_member_account_idx` (`accountId`,`status`),
  CONSTRAINT `network_shared_feed_member_feed_fk` FOREIGN KEY (`feedId`) REFERENCES `network_shared_feeds`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_shared_feed_member_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_shared_feed_categories` (
  `id` int NOT NULL AUTO_INCREMENT,
  `feedId` int NOT NULL,
  `categoryId` int NOT NULL,
  CONSTRAINT `network_shared_feed_categories_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_shared_feed_category_unique` UNIQUE(`feedId`,`categoryId`),
  CONSTRAINT `network_shared_feed_category_feed_fk` FOREIGN KEY (`feedId`) REFERENCES `network_shared_feeds`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_shared_feed_category_category_fk` FOREIGN KEY (`categoryId`) REFERENCES `network_categories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_feed_preferences` (
  `accountId` int NOT NULL,
  `mode` enum('recommended','chronological') NOT NULL DEFAULT 'recommended',
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `network_feed_preferences_account` PRIMARY KEY(`accountId`),
  CONSTRAINT `network_feed_preferences_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_feed_category_preferences` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `categoryId` int NOT NULL,
  `preference` enum('more','less') NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  CONSTRAINT `network_feed_category_preferences_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_feed_category_preference_unique` UNIQUE(`accountId`,`categoryId`),
  INDEX `network_feed_category_preference_expiry_idx` (`accountId`,`expiresAt`),
  CONSTRAINT `network_feed_category_preference_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_feed_category_preference_category_fk` FOREIGN KEY (`categoryId`) REFERENCES `network_categories`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_club_prompts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clubId` int NOT NULL,
  `creatorId` int NOT NULL,
  `title` varchar(100) NOT NULL,
  `prompt` varchar(500) NOT NULL,
  `startsAt` timestamp NOT NULL DEFAULT (now()),
  `endsAt` timestamp NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_club_prompts_id` PRIMARY KEY(`id`),
  INDEX `network_club_prompts_club_idx` (`clubId`,`endsAt`),
  CONSTRAINT `network_club_prompts_club_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_club_prompts_creator_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_club_prompt_responses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `promptId` int NOT NULL,
  `accountId` int NOT NULL,
  `body` varchar(1000) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_club_prompt_responses_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_club_prompt_response_unique` UNIQUE(`promptId`,`accountId`),
  INDEX `network_club_prompt_response_prompt_idx` (`promptId`,`createdAt`),
  CONSTRAINT `network_club_prompt_response_prompt_fk` FOREIGN KEY (`promptId`) REFERENCES `network_club_prompts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_club_prompt_response_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_shared_boards` (
  `id` int NOT NULL AUTO_INCREMENT,
  `scopeType` enum('club','conversation') NOT NULL,
  `scopeId` int NOT NULL,
  `creatorId` int NOT NULL,
  `title` varchar(80) NOT NULL DEFAULT 'Sonra Bak',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_shared_boards_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_shared_board_scope_unique` UNIQUE(`scopeType`,`scopeId`),
  CONSTRAINT `network_shared_board_creator_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE `network_shared_board_items` (
  `id` int NOT NULL AUTO_INCREMENT,
  `boardId` int NOT NULL,
  `addedBy` int NOT NULL,
  `postId` int NULL,
  `url` varchar(2048) NULL,
  `title` varchar(160) NOT NULL,
  `note` varchar(500) NOT NULL DEFAULT '',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_shared_board_items_id` PRIMARY KEY(`id`),
  INDEX `network_shared_board_items_board_idx` (`boardId`,`id`),
  CONSTRAINT `network_shared_board_items_board_fk` FOREIGN KEY (`boardId`) REFERENCES `network_shared_boards`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_shared_board_items_added_by_fk` FOREIGN KEY (`addedBy`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_shared_board_items_post_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `network_room_highlights` (
  `id` int NOT NULL AUTO_INCREMENT,
  `roomId` varchar(64) NOT NULL,
  `creatorId` int NOT NULL,
  `clubId` int NULL,
  `title` varchar(100) NOT NULL,
  `body` varchar(1000) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  CONSTRAINT `network_room_highlights_id` PRIMARY KEY(`id`),
  INDEX `network_room_highlights_room_idx` (`roomId`,`id`),
  CONSTRAINT `network_room_highlights_creator_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_room_highlights_club_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs`(`id`) ON DELETE SET NULL
);
--> statement-breakpoint
CREATE TABLE `network_room_highlight_members` (
  `id` int NOT NULL AUTO_INCREMENT,
  `highlightId` int NOT NULL,
  `accountId` int NOT NULL,
  CONSTRAINT `network_room_highlight_members_id` PRIMARY KEY(`id`),
  CONSTRAINT `network_room_highlight_member_unique` UNIQUE(`highlightId`,`accountId`),
  CONSTRAINT `network_room_highlight_member_highlight_fk` FOREIGN KEY (`highlightId`) REFERENCES `network_room_highlights`(`id`) ON DELETE CASCADE,
  CONSTRAINT `network_room_highlight_member_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
