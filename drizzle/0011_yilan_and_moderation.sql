ALTER TABLE `network_account_moderation_actions`
  MODIFY COLUMN `action` ENUM('suspend','freeze','ban','restore') NOT NULL;
--> statement-breakpoint

CREATE TABLE `network_game_scores` (
  `id` int NOT NULL AUTO_INCREMENT,
  `game` varchar(32) NOT NULL,
  `accountId` int NOT NULL,
  `bestScore` int NOT NULL DEFAULT 0,
  `totalPoints` int NOT NULL DEFAULT 0,
  `gamesPlayed` int NOT NULL DEFAULT 0,
  `updatedAt` timestamp NOT NULL DEFAULT CURRENT_TIMESTAMP ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_game_scores_game_account_unique` (`game`,`accountId`),
  KEY `network_game_scores_leaderboard_idx` (`game`,`totalPoints`,`bestScore`),
  CONSTRAINT `network_game_scores_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
);
