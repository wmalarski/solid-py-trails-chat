CREATE TABLE `route_folders` (
	`id` text PRIMARY KEY,
	`name` text collate nocase NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `route_plans` (
	`id` text PRIMARY KEY,
	`name` text NOT NULL,
	`folder_id` text,
	`points` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`visible` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	CONSTRAINT `fk_route_plans_folder_id_route_folders_id_fk` FOREIGN KEY (`folder_id`) REFERENCES `route_folders`(`id`) ON DELETE SET NULL,
	CONSTRAINT "route_plans_done_check" CHECK("done" in (0, 1)),
	CONSTRAINT "route_plans_visible_check" CHECK("visible" in (0, 1))
);
--> statement-breakpoint
CREATE UNIQUE INDEX `route_folders_name_unique` ON `route_folders` (`name`);--> statement-breakpoint
CREATE INDEX `route_plans_folder_id_index` ON `route_plans` (`folder_id`);--> statement-breakpoint
CREATE INDEX `route_plans_created_at_index` ON `route_plans` ("created_at" desc);