CREATE TABLE `network_design_state` (
	`id` int NOT NULL,
	`draft` longtext NOT NULL,
	`published` longtext NOT NULL,
	`previous` longtext,
	`revision` int NOT NULL DEFAULT 0,
	`publishedAt` timestamp,
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_design_state_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE TABLE `network_moderators` (
	`id` int AUTO_INCREMENT NOT NULL,
	`accountId` int NOT NULL,
	`permissions` text NOT NULL,
	`badgeMediaId` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	`updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
	CONSTRAINT `network_moderators_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_moderators_account_unique` UNIQUE(`accountId`)
);
--> statement-breakpoint
ALTER TABLE `network_accounts` MODIFY COLUMN `role` enum('member','admin','owner','moderator') NOT NULL DEFAULT 'member';--> statement-breakpoint
ALTER TABLE `network_media` MODIFY COLUMN `purpose` enum('post','avatar','cover','badge','design') NOT NULL;--> statement-breakpoint
ALTER TABLE `network_moderators` ADD CONSTRAINT `network_moderators_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;