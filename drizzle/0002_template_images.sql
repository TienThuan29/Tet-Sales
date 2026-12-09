ALTER TABLE `templates` ADD `images` text DEFAULT '[]' NOT NULL;--> statement-breakpoint
UPDATE `templates` SET `images` = json_array(`image_key`) WHERE `image_key` IS NOT NULL;
