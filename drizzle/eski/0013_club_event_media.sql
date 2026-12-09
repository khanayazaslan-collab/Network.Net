ALTER TABLE `network_club_events`
  ADD COLUMN `mediaId` int NULL;
--> statement-breakpoint
ALTER TABLE `network_club_events`
  ADD KEY `network_club_events_media_idx` (`mediaId`);
