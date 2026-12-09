CREATE TABLE IF NOT EXISTS `network_streams` (
  `id` int NOT NULL AUTO_INCREMENT,
  `roomId` varchar(64) NOT NULL,
  `hostId` int NOT NULL,
  `title` varchar(120) NOT NULL,
  `category` varchar(48) NOT NULL DEFAULT 'Sohbet',
  `hasVideo` boolean NOT NULL DEFAULT true,
  `hasScreenShare` boolean NOT NULL DEFAULT false,
  `endedAt` timestamp NULL,
  `peakViewers` int NOT NULL DEFAULT 0,
  `chatMessages` int NOT NULL DEFAULT 0,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_streams_room_unique` (`roomId`),
  KEY `network_streams_host_idx` (`hostId`,`createdAt`),
  CONSTRAINT `network_streams_host_fk` FOREIGN KEY (`hostId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_stream_chat_roles` (
  `id` int NOT NULL AUTO_INCREMENT,
  `streamId` varchar(64) NOT NULL,
  `accountId` int NOT NULL,
  `role` enum('moderator') NOT NULL DEFAULT 'moderator',
  `grantedBy` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_stream_chat_roles_unique` (`streamId`,`accountId`),
  KEY `network_stream_chat_roles_stream_idx` (`streamId`),
  CONSTRAINT `network_stream_chat_roles_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_stream_chat_roles_granted_fk` FOREIGN KEY (`grantedBy`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE TABLE IF NOT EXISTS `network_stream_chat_bans` (
  `id` int NOT NULL AUTO_INCREMENT,
  `streamId` varchar(64) NOT NULL,
  `accountId` int NOT NULL,
  `scope` enum('chat','view') NOT NULL DEFAULT 'chat',
  `bannedBy` int NOT NULL,
  `reason` varchar(200),
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_stream_chat_bans_unique` (`streamId`,`accountId`),
  KEY `network_stream_chat_bans_stream_idx` (`streamId`),
  CONSTRAINT `network_stream_chat_bans_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_stream_chat_bans_by_fk` FOREIGN KEY (`bannedBy`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
