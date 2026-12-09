ALTER TABLE `network_entitlements`
	ADD COLUMN `tier` enum('netter','networker','netrunner') NOT NULL DEFAULT 'netter';
--> statement-breakpoint
UPDATE `network_entitlements`
SET `tier`='netrunner'
WHERE `source`='owner';
