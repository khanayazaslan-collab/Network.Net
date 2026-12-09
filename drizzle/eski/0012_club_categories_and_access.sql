ALTER TABLE `network_club_channels`
  ADD COLUMN `category` varchar(48) NOT NULL DEFAULT 'Genel' AFTER `kind`;
--> statement-breakpoint
ALTER TABLE `network_club_channels`
  ADD COLUMN `accessRole` enum('member','moderator','owner') NOT NULL DEFAULT 'member' AFTER `category`;
--> statement-breakpoint
ALTER TABLE `network_club_messages`
  ADD COLUMN `isPinned` boolean NOT NULL DEFAULT false AFTER `body`;
