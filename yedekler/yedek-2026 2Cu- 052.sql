-- MySQL dump 10.13  Distrib 8.4.13, for Linux (x86_64)
--
-- Host: localhost    Database: network
-- ------------------------------------------------------
-- Server version	8.4.13

/*!40101 SET @OLD_CHARACTER_SET_CLIENT=@@CHARACTER_SET_CLIENT */;
/*!40101 SET @OLD_CHARACTER_SET_RESULTS=@@CHARACTER_SET_RESULTS */;
/*!40101 SET @OLD_COLLATION_CONNECTION=@@COLLATION_CONNECTION */;
/*!50503 SET NAMES utf8mb4 */;
/*!40103 SET @OLD_TIME_ZONE=@@TIME_ZONE */;
/*!40103 SET TIME_ZONE='+00:00' */;
/*!40014 SET @OLD_UNIQUE_CHECKS=@@UNIQUE_CHECKS, UNIQUE_CHECKS=0 */;
/*!40014 SET @OLD_FOREIGN_KEY_CHECKS=@@FOREIGN_KEY_CHECKS, FOREIGN_KEY_CHECKS=0 */;
/*!40101 SET @OLD_SQL_MODE=@@SQL_MODE, SQL_MODE='NO_AUTO_VALUE_ON_ZERO' */;
/*!40111 SET @OLD_SQL_NOTES=@@SQL_NOTES, SQL_NOTES=0 */;

--
-- Table structure for table `__drizzle_migrations`
--

DROP TABLE IF EXISTS `__drizzle_migrations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `__drizzle_migrations` (
  `id` bigint unsigned NOT NULL AUTO_INCREMENT,
  `hash` text NOT NULL,
  `created_at` bigint DEFAULT NULL,
  PRIMARY KEY (`id`),
  UNIQUE KEY `id` (`id`)
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `__drizzle_migrations`
--

LOCK TABLES `__drizzle_migrations` WRITE;
/*!40000 ALTER TABLE `__drizzle_migrations` DISABLE KEYS */;
INSERT INTO `__drizzle_migrations` VALUES (1,'814a08e40d7fc2bcfd458759d18319198ca8ae394f2fa15617a78678e9c9c93b',1763372440610),(2,'a6ed697e53a1134da53e76bc93519effdb22b1db9a7e6a9ba32b0221b1795884',1793943616282),(3,'8e8837611c92809ebb4989a535c7bc101d738a42b781ab073c6d392e05f235c0',1793943703048),(4,'aa83781bd13ce1dabc0ef41343635b1ac3dde7b57157d1dcda1af8e989c9883a',1794095170750);
/*!40000 ALTER TABLE `__drizzle_migrations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_accounts`
--

DROP TABLE IF EXISTS `network_accounts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_accounts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `email` varchar(320) DEFAULT NULL,
  `username` varchar(64) DEFAULT NULL,
  `passwordHash` varchar(512) NOT NULL,
  `displayName` varchar(120) NOT NULL,
  `badge` varchar(64) NOT NULL DEFAULT '',
  `bio` varchar(2000) NOT NULL DEFAULT '',
  `avatarId` int DEFAULT NULL,
  `coverId` int DEFAULT NULL,
  `theme` enum('light','dark') NOT NULL DEFAULT 'light',
  `profileVisibility` enum('public','private') NOT NULL DEFAULT 'public',
  `messagePrivacy` enum('members','followers') NOT NULL DEFAULT 'members',
  `role` enum('member','admin','owner','moderator') NOT NULL DEFAULT 'member',
  `emailVerified` tinyint(1) NOT NULL DEFAULT '0',
  `disabled` tinyint(1) NOT NULL DEFAULT '0',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_accounts_email_unique` (`email`),
  UNIQUE KEY `network_accounts_username_unique` (`username`),
  KEY `network_accounts_display_name_idx` (`displayName`)
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_accounts`
--

LOCK TABLES `network_accounts` WRITE;
/*!40000 ALTER TABLE `network_accounts` DISABLE KEYS */;
INSERT INTO `network_accounts` VALUES (1,NULL,'Docka','scrypt$32768$8$1$BvoPm8XlhFq24Q1th9XBcA$eZ1wYmIolAC4ZabbEu2BlRTLPM_WmoMJYdOjyXsxRle5PRlTYQdpNR8lCRaBHIxtX_zR_OepwNmDw4wS0PxP-A','Docka','calligraphic-d','The Fucking CEO',4,2,'dark','public','members','owner',0,0,'2026-11-17 01:09:57','2026-11-17 01:54:31');
/*!40000 ALTER TABLE `network_accounts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_blocks`
--

DROP TABLE IF EXISTS `network_blocks`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_blocks` (
  `id` int NOT NULL AUTO_INCREMENT,
  `blockerId` int NOT NULL,
  `blockedId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_blocks_pair_unique` (`blockerId`,`blockedId`),
  KEY `network_blocks_blockedId_network_accounts_id_fk` (`blockedId`),
  CONSTRAINT `network_blocks_blockedId_network_accounts_id_fk` FOREIGN KEY (`blockedId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_blocks_blockerId_network_accounts_id_fk` FOREIGN KEY (`blockerId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_blocks`
--

LOCK TABLES `network_blocks` WRITE;
/*!40000 ALTER TABLE `network_blocks` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_blocks` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_bootstrap`
--

DROP TABLE IF EXISTS `network_bootstrap`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_bootstrap` (
  `id` int NOT NULL,
  `adminId` int DEFAULT NULL,
  `initializedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_bootstrap`
--

LOCK TABLES `network_bootstrap` WRITE;
/*!40000 ALTER TABLE `network_bootstrap` DISABLE KEYS */;
INSERT INTO `network_bootstrap` VALUES (1,1,'2026-11-17 01:09:58');
/*!40000 ALTER TABLE `network_bootstrap` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_conversations`
--

DROP TABLE IF EXISTS `network_conversations`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_conversations` (
  `id` int NOT NULL AUTO_INCREMENT,
  `userOneId` int NOT NULL,
  `userTwoId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_conversations_pair_unique` (`userOneId`,`userTwoId`),
  KEY `network_conversations_user_two_idx` (`userTwoId`),
  CONSTRAINT `network_conversations_userOneId_network_accounts_id_fk` FOREIGN KEY (`userOneId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_conversations_userTwoId_network_accounts_id_fk` FOREIGN KEY (`userTwoId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_conversations`
--

LOCK TABLES `network_conversations` WRITE;
/*!40000 ALTER TABLE `network_conversations` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_conversations` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_design_state`
--

DROP TABLE IF EXISTS `network_design_state`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_design_state` (
  `id` int NOT NULL,
  `draft` longtext NOT NULL,
  `published` longtext NOT NULL,
  `previous` longtext,
  `revision` int NOT NULL DEFAULT '0',
  `publishedAt` timestamp NULL DEFAULT NULL,
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_design_state`
--

LOCK TABLES `network_design_state` WRITE;
/*!40000 ALTER TABLE `network_design_state` DISABLE KEYS */;
INSERT INTO `network_design_state` VALUES (1,'{\"version\":1,\"font\":\"sans\",\"radius\":12,\"light\":{\"background\":\"#f0f8ff\",\"surface\":\"#f0f8ff\",\"elevated\":\"#ffffff\",\"text\":\"#1d304e\",\"muted\":\"#5B6473\",\"border\":\"#234271\",\"accent\":\"#1d3490\",\"accentSoft\":\"#FBECEE\",\"navy\":\"#1F3354\",\"success\":\"#06c669\",\"error\":\"#ff001e\",\"warning\":\"#ffb300\"},\"dark\":{\"background\":\"#141821\",\"surface\":\"#1E2430\",\"elevated\":\"#37445c\",\"text\":\"#bbc9f1\",\"muted\":\"#e0e6f1\",\"border\":\"#465a81\",\"accent\":\"#7c80f3\",\"accentSoft\":\"#4c36a6\",\"navy\":\"#365da1\",\"success\":\"#09b1c8\",\"error\":\"#b30015\",\"warning\":\"#db9b06\"},\"icons\":{\"feed\":\"home\",\"discover\":\"search\",\"compose\":\"add-box\",\"messages\":\"chat-bubble-outline\",\"profile\":\"person-outline\"},\"blocks\":[]}','{\"version\":1,\"font\":\"sans\",\"radius\":12,\"light\":{\"background\":\"#f0f8ff\",\"surface\":\"#f0f8ff\",\"elevated\":\"#ffffff\",\"text\":\"#1d304e\",\"muted\":\"#5B6473\",\"border\":\"#234271\",\"accent\":\"#1d3490\",\"accentSoft\":\"#FBECEE\",\"navy\":\"#1F3354\",\"success\":\"#06c669\",\"error\":\"#ff001e\",\"warning\":\"#ffb300\"},\"dark\":{\"background\":\"#141821\",\"surface\":\"#1E2430\",\"elevated\":\"#37445c\",\"text\":\"#bbc9f1\",\"muted\":\"#e0e6f1\",\"border\":\"#465a81\",\"accent\":\"#7c80f3\",\"accentSoft\":\"#4c36a6\",\"navy\":\"#365da1\",\"success\":\"#09b1c8\",\"error\":\"#b30015\",\"warning\":\"#db9b06\"},\"icons\":{\"feed\":\"home\",\"discover\":\"search\",\"compose\":\"add-box\",\"messages\":\"chat-bubble-outline\",\"profile\":\"person-outline\"},\"blocks\":[]}','{\"version\":1,\"font\":\"sans\",\"radius\":12,\"light\":{\"background\":\"#f0f8ff\",\"surface\":\"#f0f8ff\",\"elevated\":\"#ffffff\",\"text\":\"#1d304e\",\"muted\":\"#5B6473\",\"border\":\"#234271\",\"accent\":\"#1d3490\",\"accentSoft\":\"#FBECEE\",\"navy\":\"#1F3354\",\"success\":\"#06c669\",\"error\":\"#ff001e\",\"warning\":\"#ffb300\"},\"dark\":{\"background\":\"#141821\",\"surface\":\"#1E2430\",\"elevated\":\"#37445c\",\"text\":\"#bbc9f1\",\"muted\":\"#e0e6f1\",\"border\":\"#465a81\",\"accent\":\"#7c80f3\",\"accentSoft\":\"#4c36a6\",\"navy\":\"#365da1\",\"success\":\"#09b1c8\",\"error\":\"#b30015\",\"warning\":\"#db9b06\"},\"icons\":{\"feed\":\"home\",\"discover\":\"search\",\"compose\":\"add-box\",\"messages\":\"chat-bubble-outline\",\"profile\":\"person-outline\"},\"blocks\":[]}',92,'2026-11-17 01:38:05','2026-11-17 01:38:05');
/*!40000 ALTER TABLE `network_design_state` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_email_tokens`
--

DROP TABLE IF EXISTS `network_email_tokens`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_email_tokens` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `kind` enum('verify','reset') NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `usedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_email_tokens_tokenHash_unique` (`tokenHash`),
  KEY `network_email_tokens_account_kind_idx` (`accountId`,`kind`),
  CONSTRAINT `network_email_tokens_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_email_tokens`
--

LOCK TABLES `network_email_tokens` WRITE;
/*!40000 ALTER TABLE `network_email_tokens` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_email_tokens` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_entitlements`
--

DROP TABLE IF EXISTS `network_entitlements`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_entitlements` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `kind` enum('premium') NOT NULL,
  `source` enum('owner','admin','purchase') NOT NULL,
  `expiresAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_entitlements_account_kind_unique` (`accountId`,`kind`),
  CONSTRAINT `network_entitlements_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_entitlements`
--

LOCK TABLES `network_entitlements` WRITE;
/*!40000 ALTER TABLE `network_entitlements` DISABLE KEYS */;
INSERT INTO `network_entitlements` VALUES (1,1,'premium','owner',NULL,'2026-11-17 01:09:57');
/*!40000 ALTER TABLE `network_entitlements` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_follows`
--

DROP TABLE IF EXISTS `network_follows`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_follows` (
  `id` int NOT NULL AUTO_INCREMENT,
  `followerId` int NOT NULL,
  `followingId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_follows_pair_unique` (`followerId`,`followingId`),
  KEY `network_follows_following_idx` (`followingId`),
  CONSTRAINT `network_follows_followerId_network_accounts_id_fk` FOREIGN KEY (`followerId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_follows_followingId_network_accounts_id_fk` FOREIGN KEY (`followingId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_follows`
--

LOCK TABLES `network_follows` WRITE;
/*!40000 ALTER TABLE `network_follows` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_follows` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_invites`
--

DROP TABLE IF EXISTS `network_invites`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_invites` (
  `id` int NOT NULL AUTO_INCREMENT,
  `tokenHash` varchar(64) NOT NULL,
  `createdBy` int NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `usedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_invites_tokenHash_unique` (`tokenHash`),
  KEY `network_invites_createdBy_network_accounts_id_fk` (`createdBy`),
  KEY `network_invites_active_idx` (`expiresAt`,`usedAt`),
  CONSTRAINT `network_invites_createdBy_network_accounts_id_fk` FOREIGN KEY (`createdBy`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_invites`
--

LOCK TABLES `network_invites` WRITE;
/*!40000 ALTER TABLE `network_invites` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_invites` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_likes`
--

DROP TABLE IF EXISTS `network_likes`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_likes` (
  `id` int NOT NULL AUTO_INCREMENT,
  `postId` int NOT NULL,
  `accountId` int NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_likes_post_account_unique` (`postId`,`accountId`),
  KEY `network_likes_accountId_network_accounts_id_fk` (`accountId`),
  KEY `network_likes_post_idx` (`postId`),
  CONSTRAINT `network_likes_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_likes_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_likes`
--

LOCK TABLES `network_likes` WRITE;
/*!40000 ALTER TABLE `network_likes` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_likes` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_media`
--

DROP TABLE IF EXISTS `network_media`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_media` (
  `id` int NOT NULL AUTO_INCREMENT,
  `ownerId` int NOT NULL,
  `purpose` enum('post','avatar','cover','badge','design') NOT NULL,
  `mimeType` varchar(64) NOT NULL,
  `byteSize` int NOT NULL,
  `width` int NOT NULL,
  `height` int NOT NULL,
  `storageKey` varchar(255) NOT NULL,
  `objectKey` varchar(128) NOT NULL,
  `nonce` varchar(64) NOT NULL,
  `authTag` varchar(64) NOT NULL,
  `deletedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_media_storageKey_unique` (`storageKey`),
  KEY `network_media_owner_idx` (`ownerId`,`deletedAt`),
  CONSTRAINT `network_media_ownerId_network_accounts_id_fk` FOREIGN KEY (`ownerId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=5 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_media`
--

LOCK TABLES `network_media` WRITE;
/*!40000 ALTER TABLE `network_media` DISABLE KEYS */;
INSERT INTO `network_media` VALUES (1,1,'avatar','image/jpeg',37926,480,480,'network/media/1/7819e0dc-d585-47d3-8e1a-59939055ef77_1fb31c02.encrypted','9Mb7psKPqxyr1chfKVeU5SLpe104aLy1fOUrEnQDlbI','7_yF-fmyaFOD5pM3','BYKXL2LodFP6J_foIwWgIg',NULL,'2026-11-17 01:53:40'),(2,1,'cover','image/jpeg',23747,1500,500,'network/media/1/7ec5bf76-1222-4afd-87d8-ad938d0cdc73_8e4e7415.encrypted','PAjV8yMWnNtbMdtda_sHs54EvSPhHY9XGYf9tBipAlg','af1EMy8g5yoadHeG','G7XJ5G3tBopt-i8wAzjwkw',NULL,'2026-11-17 01:53:40'),(3,1,'post','image/jpeg',22418,1600,491,'network/media/1/105666ba-e319-4f1c-8dbc-06281a529d9d_4f500ff5.encrypted','FGU6Isu3M6JwxbRg-wlZ-FyWPpAP7rVSLDtfZK5YxSA','k-yOL7fL1RApi7aE','-0rd2BSOtPV_AN_S6QmUGg',NULL,'2026-11-17 01:54:10'),(4,1,'avatar','image/jpeg',36624,480,480,'network/media/1/73e39c1b-b2c6-4cc2-b4f8-5198da7e02b8_243c3f3b.encrypted','J5dvnHJe1IuR8Y0GU4QP23XW-9i3l7p8YXaFWYWHEFA','pfBvEcGDTORahmL_','DWl3dbgfIAxCUvQ5A0lR-g',NULL,'2026-11-17 01:54:31');
/*!40000 ALTER TABLE `network_media` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_messages`
--

DROP TABLE IF EXISTS `network_messages`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_messages` (
  `id` int NOT NULL AUTO_INCREMENT,
  `conversationId` int NOT NULL,
  `senderId` int NOT NULL,
  `body` text NOT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `network_messages_senderId_network_accounts_id_fk` (`senderId`),
  KEY `network_messages_conversation_idx` (`conversationId`,`id`),
  CONSTRAINT `network_messages_conversationId_network_conversations_id_fk` FOREIGN KEY (`conversationId`) REFERENCES `network_conversations` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_messages_senderId_network_accounts_id_fk` FOREIGN KEY (`senderId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_messages`
--

LOCK TABLES `network_messages` WRITE;
/*!40000 ALTER TABLE `network_messages` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_messages` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_moderators`
--

DROP TABLE IF EXISTS `network_moderators`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_moderators` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `permissions` text NOT NULL,
  `badgeMediaId` int DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_moderators_account_unique` (`accountId`),
  CONSTRAINT `network_moderators_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_moderators`
--

LOCK TABLES `network_moderators` WRITE;
/*!40000 ALTER TABLE `network_moderators` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_moderators` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_posts`
--

DROP TABLE IF EXISTS `network_posts`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_posts` (
  `id` int NOT NULL AUTO_INCREMENT,
  `authorId` int NOT NULL,
  `body` text NOT NULL,
  `mediaId` int DEFAULT NULL,
  `visibility` enum('public','followers','private') NOT NULL DEFAULT 'public',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `deletedAt` timestamp NULL DEFAULT NULL,
  PRIMARY KEY (`id`),
  KEY `network_posts_authorId_network_accounts_id_fk` (`authorId`),
  KEY `network_posts_feed_idx` (`createdAt`,`deletedAt`,`authorId`),
  CONSTRAINT `network_posts_authorId_network_accounts_id_fk` FOREIGN KEY (`authorId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=2 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_posts`
--

LOCK TABLES `network_posts` WRITE;
/*!40000 ALTER TABLE `network_posts` DISABLE KEYS */;
INSERT INTO `network_posts` VALUES (1,1,'Yüksel Türk, senin için yükselmenin hududu yoktur.',3,'public','2026-11-17 01:54:10',NULL);
/*!40000 ALTER TABLE `network_posts` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_reports`
--

DROP TABLE IF EXISTS `network_reports`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_reports` (
  `id` int NOT NULL AUTO_INCREMENT,
  `reporterId` int NOT NULL,
  `userId` int DEFAULT NULL,
  `postId` int DEFAULT NULL,
  `reason` varchar(160) NOT NULL,
  `details` text,
  `status` enum('open','resolved') NOT NULL DEFAULT 'open',
  `resolvedBy` int DEFAULT NULL,
  `resolvedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  KEY `network_reports_reporterId_network_accounts_id_fk` (`reporterId`),
  KEY `network_reports_userId_network_accounts_id_fk` (`userId`),
  KEY `network_reports_postId_network_posts_id_fk` (`postId`),
  KEY `network_reports_status_idx` (`status`,`createdAt`),
  CONSTRAINT `network_reports_postId_network_posts_id_fk` FOREIGN KEY (`postId`) REFERENCES `network_posts` (`id`) ON DELETE SET NULL,
  CONSTRAINT `network_reports_reporterId_network_accounts_id_fk` FOREIGN KEY (`reporterId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE,
  CONSTRAINT `network_reports_userId_network_accounts_id_fk` FOREIGN KEY (`userId`) REFERENCES `network_accounts` (`id`) ON DELETE SET NULL
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_reports`
--

LOCK TABLES `network_reports` WRITE;
/*!40000 ALTER TABLE `network_reports` DISABLE KEYS */;
/*!40000 ALTER TABLE `network_reports` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `network_sessions`
--

DROP TABLE IF EXISTS `network_sessions`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `network_sessions` (
  `id` int NOT NULL AUTO_INCREMENT,
  `accountId` int NOT NULL,
  `tokenHash` varchar(64) NOT NULL,
  `expiresAt` timestamp NOT NULL,
  `revokedAt` timestamp NULL DEFAULT NULL,
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `lastSeenAt` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `network_sessions_tokenHash_unique` (`tokenHash`),
  KEY `network_sessions_account_idx` (`accountId`,`expiresAt`),
  CONSTRAINT `network_sessions_accountId_network_accounts_id_fk` FOREIGN KEY (`accountId`) REFERENCES `network_accounts` (`id`) ON DELETE CASCADE
) ENGINE=InnoDB AUTO_INCREMENT=3 DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `network_sessions`
--

LOCK TABLES `network_sessions` WRITE;
/*!40000 ALTER TABLE `network_sessions` DISABLE KEYS */;
INSERT INTO `network_sessions` VALUES (1,1,'f112967fdeb505897d91745612b4025f35e210229f915e42f702092d0cfb0c0d','2026-12-17 01:19:20',NULL,'2026-11-17 01:19:19','2026-11-17 04:33:23'),(2,1,'71967aa1e56edeed8aac45fe93445298442a3e0e925723a1c574984ae8bd3aba','2026-12-17 01:38:32',NULL,'2026-11-17 01:38:31','2026-11-17 01:45:59');
/*!40000 ALTER TABLE `network_sessions` ENABLE KEYS */;
UNLOCK TABLES;

--
-- Table structure for table `users`
--

DROP TABLE IF EXISTS `users`;
/*!40101 SET @saved_cs_client     = @@character_set_client */;
/*!50503 SET character_set_client = utf8mb4 */;
CREATE TABLE `users` (
  `id` int NOT NULL AUTO_INCREMENT,
  `openId` varchar(64) NOT NULL,
  `name` text,
  `email` varchar(320) DEFAULT NULL,
  `loginMethod` varchar(64) DEFAULT NULL,
  `role` enum('user','admin') NOT NULL DEFAULT 'user',
  `createdAt` timestamp NOT NULL DEFAULT (now()),
  `updatedAt` timestamp NOT NULL DEFAULT (now()) ON UPDATE CURRENT_TIMESTAMP,
  `lastSignedIn` timestamp NOT NULL DEFAULT (now()),
  PRIMARY KEY (`id`),
  UNIQUE KEY `users_openId_unique` (`openId`)
) ENGINE=InnoDB DEFAULT CHARSET=utf8mb4 COLLATE=utf8mb4_0900_ai_ci;
/*!40101 SET character_set_client = @saved_cs_client */;

--
-- Dumping data for table `users`
--

LOCK TABLES `users` WRITE;
/*!40000 ALTER TABLE `users` DISABLE KEYS */;
/*!40000 ALTER TABLE `users` ENABLE KEYS */;
UNLOCK TABLES;
/*!40103 SET TIME_ZONE=@OLD_TIME_ZONE */;

/*!40101 SET SQL_MODE=@OLD_SQL_MODE */;
/*!40014 SET FOREIGN_KEY_CHECKS=@OLD_FOREIGN_KEY_CHECKS */;
/*!40014 SET UNIQUE_CHECKS=@OLD_UNIQUE_CHECKS */;
/*!40101 SET CHARACTER_SET_CLIENT=@OLD_CHARACTER_SET_CLIENT */;
/*!40101 SET CHARACTER_SET_RESULTS=@OLD_CHARACTER_SET_RESULTS */;
/*!40101 SET COLLATION_CONNECTION=@OLD_COLLATION_CONNECTION */;
/*!40111 SET SQL_NOTES=@OLD_SQL_NOTES */;

-- Dump completed on 2026-11-26 21:52:31
