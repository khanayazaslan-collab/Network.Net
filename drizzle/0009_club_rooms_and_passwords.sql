ALTER TABLE `network_clubs`
  ADD COLUMN `passwordHash` varchar(512) NULL AFTER `description`;
--> statement-breakpoint
ALTER TABLE `network_club_channels`
  MODIFY COLUMN `kind` enum('text','voice','video') NOT NULL DEFAULT 'text';
