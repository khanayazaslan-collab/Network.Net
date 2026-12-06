ALTER TABLE `network_club_events`
  ADD COLUMN `mediaId` int NULL,
  ADD KEY `network_club_events_media_idx` (`mediaId`);
