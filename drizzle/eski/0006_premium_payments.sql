CREATE TABLE `network_premium_payments` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`checkoutId` varchar(64) NOT NULL,
	`checkoutToken` varchar(128),
	`checkoutFormContent` longtext,
	`subscriptionReferenceCode` varchar(128),
	`premiumTier` enum('netter','networker','netrunner') NOT NULL,
	`period` enum('monthly','yearly') NOT NULL,
	`status` enum('pending','active','failed','canceled','unpaid') NOT NULL DEFAULT 'pending',
	`expiresAt` timestamp,
	`lastWebhookAt` varchar(32),
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_premium_payments_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_premium_payments_checkout_unique` UNIQUE(`checkoutId`),
	CONSTRAINT `network_premium_payments_token_unique` UNIQUE(`checkoutToken`),
	CONSTRAINT `network_premium_payments_subscription_unique` UNIQUE(`subscriptionReferenceCode`),
	CONSTRAINT `network_premium_payments_account_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE CASCADE
);
--> statement-breakpoint
CREATE INDEX `network_premium_payments_account_idx` ON `network_premium_payments` (`accountId`);
