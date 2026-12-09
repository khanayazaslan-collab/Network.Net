CREATE TABLE `network_categories` (
	`id` int NOT NULL AUTO_INCREMENT,
	`slug` varchar(64) NOT NULL,
	`name` varchar(100) NOT NULL,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_categories_slug_unique` UNIQUE(`slug`)
);
--> statement-breakpoint
CREATE TABLE `network_post_categories` (
	`id` int NOT NULL AUTO_INCREMENT,
	`postId` int NOT NULL,
	`categoryId` int NOT NULL,
	CONSTRAINT `network_post_categories_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_post_categories_pair_unique` UNIQUE(`postId`,`categoryId`)
);
--> statement-breakpoint
CREATE INDEX `network_post_categories_category_idx` ON `network_post_categories` (`categoryId`);
--> statement-breakpoint
ALTER TABLE `network_post_categories` ADD CONSTRAINT `network_post_categories_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `network_post_categories` ADD CONSTRAINT `network_post_categories_categoryId_network_categories_id_fk` FOREIGN KEY (`categoryId`) REFERENCES `network_categories`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE `network_post_views` (
	`id` int NOT NULL AUTO_INCREMENT,
	`postId` int NOT NULL,
	`accountId` int NOT NULL,
	`seenCount` int NOT NULL DEFAULT 0,
	`lastSeenAt` timestamp NOT NULL DEFAULT (now()),
	`totalDwellMs` int NOT NULL DEFAULT 0,
	CONSTRAINT `network_post_views_id` PRIMARY KEY(`id`),
	CONSTRAINT `network_post_views_post_account_unique` UNIQUE(`postId`,`accountId`)
);
--> statement-breakpoint
CREATE INDEX `network_post_views_account_idx` ON `network_post_views` (`accountId`,`lastSeenAt`);
--> statement-breakpoint
ALTER TABLE `network_post_views` ADD CONSTRAINT `network_post_views_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `network_post_views` ADD CONSTRAINT `network_post_views_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
CREATE TABLE `network_post_interactions` (
	`id` int NOT NULL AUTO_INCREMENT,
	`postId` int NOT NULL,
	`accountId` int NOT NULL,
	`kind` enum('like','click','comment','share','save','read') NOT NULL,
	`dwellMs` int,
	`createdAt` timestamp NOT NULL DEFAULT (now()),
	CONSTRAINT `network_post_interactions_id` PRIMARY KEY(`id`)
);
--> statement-breakpoint
CREATE INDEX `network_post_interactions_account_idx` ON `network_post_interactions` (`accountId`,`createdAt`);
--> statement-breakpoint
CREATE INDEX `network_post_interactions_post_idx` ON `network_post_interactions` (`postId`,`createdAt`);
--> statement-breakpoint
ALTER TABLE `network_post_interactions` ADD CONSTRAINT `network_post_interactions_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
ALTER TABLE `network_post_interactions` ADD CONSTRAINT `network_post_interactions_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts`(`id`) ON DELETE cascade ON UPDATE no action;
--> statement-breakpoint
INSERT INTO `network_categories` (`slug`,`name`) VALUES
('general','Genel'),('technology','Teknoloji'),('art','Sanat'),('culture','Kültür'),('science','Bilim'),('sports','Spor'),('travel','Seyahat'),('food','Yemek'),('lifestyle','Yaşam');
--> statement-breakpoint
INSERT INTO `network_post_categories` (`postId`,`categoryId`)
SELECT p.`id`, c.`id` FROM `network_posts` p JOIN `network_categories` c ON c.`slug`='general';
--> statement-breakpoint
INSERT INTO `network_post_interactions` (`postId`,`accountId`,`kind`,`createdAt`)
SELECT `postId`,`accountId`,'like',`createdAt` FROM `network_likes`;
