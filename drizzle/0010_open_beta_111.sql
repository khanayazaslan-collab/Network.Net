ALTER TABLE `network_notifications`
  MODIFY COLUMN `kind` enum('message','like','comment','follow','call','update','event') NOT NULL;
--> statement-breakpoint

CREATE TABLE `network_club_events` (
  `id` int NOT NULL AUTO_INCREMENT,
  `clubId` int NOT NULL,
  `creatorId` int NOT NULL,
  `title` varchar(100) NOT NULL,
  `description` varchar(1000) NOT NULL DEFAULT '',
  `location` varchar(180) NOT NULL DEFAULT '',
  `startsAt` timestamp NOT NULL,
  `endsAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `network_club_events_club_idx` (`clubId`, `startsAt`),
  CONSTRAINT `network_club_events_club_fk` FOREIGN KEY (`clubId`) REFERENCES `network_clubs` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_club_events_creator_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint

CREATE TABLE `network_club_event_rsvps` (
  `id` int NOT NULL AUTO_INCREMENT,
  `eventId` int NOT NULL,
  `accountId` int NOT NULL,
  `status` enum('going','interested') NOT NULL DEFAULT 'going',
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_club_event_rsvp_unique` (`eventId`, `accountId`),
  KEY `network_club_event_rsvp_event_idx` (`eventId`, `status`),
  CONSTRAINT `network_club_event_rsvp_event_fk` FOREIGN KEY (`eventId`) REFERENCES `network_club_events` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_club_event_rsvp_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint

CREATE TABLE `network_beta_feedback` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `category` enum('bug','idea','usability','other') NOT NULL,
  `message` varchar(3000) NOT NULL,
  `status` enum('open','reviewing','resolved') NOT NULL DEFAULT 'open',
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `network_beta_feedback_status_idx` (`status`, `createdAt`),
  KEY `network_beta_feedback_account_idx` (`accountId`, `createdAt`),
  CONSTRAINT `network_beta_feedback_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint

CREATE TABLE `network_account_moderation_actions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `targetAccountId` int NULL,
  `targetName` varchar(120) NOT NULL,
  `actorAccountId` int NULL,
  `action` enum('suspend','restore') NOT NULL,
  `reason` varchar(500) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `network_account_moderation_target_idx` (`targetAccountId`, `createdAt`),
  KEY `network_account_moderation_actor_idx` (`actorAccountId`, `createdAt`),
  CONSTRAINT `network_account_moderation_target_fk` FOREIGN KEY (`targetAccountId`) REFERENCES `network_accounts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `network_account_moderation_actor_fk` FOREIGN KEY (`actorAccountId`) REFERENCES `network_accounts` (`id`) ON DELETE SET NULL
);
--> statement-breakpoint

ALTER TABLE `network_push_tokens`
  ADD COLUMN `notificationPreferences` varchar(1000) NOT NULL DEFAULT '{}',
  ADD COLUMN `quietStart` varchar(5) NULL,
  ADD COLUMN `quietEnd` varchar(5) NULL;
--> statement-breakpoint

CREATE TABLE `network_shared_feed_activities` (
  `id` int NOT NULL AUTO_INCREMENT,
  `feedId` int NOT NULL,
  `creatorId` int NOT NULL,
  `kind` enum('poll','event') NOT NULL,
  `title` varchar(120) NOT NULL,
  `details` varchar(1000) NOT NULL DEFAULT '',
  `options` varchar(1000) NULL,
  `startsAt` timestamp NULL,
  `endsAt` timestamp NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  KEY `network_shared_feed_activity_idx` (`feedId`, `createdAt`),
  CONSTRAINT `network_shared_feed_activity_feed_fk` FOREIGN KEY (`feedId`) REFERENCES `network_shared_feeds` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_shared_feed_activity_creator_fk` FOREIGN KEY (`creatorId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint

CREATE TABLE `network_shared_feed_activity_responses` (
  `id` int NOT NULL AUTO_INCREMENT,
  `activityId` int NOT NULL,
  `accountId` int NOT NULL,
  `response` varchar(120) NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_shared_feed_activity_response_unique` (`activityId`, `accountId`),
  KEY `network_shared_feed_activity_response_idx` (`activityId`),
  CONSTRAINT `network_shared_feed_activity_response_activity_fk` FOREIGN KEY (`activityId`) REFERENCES `network_shared_feed_activities` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_shared_feed_activity_response_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
