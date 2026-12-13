CREATE TABLE `route_folders` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text collate nocase NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL
);
--> statement-breakpoint
CREATE UNIQUE INDEX `route_folders_name_unique` ON `route_folders` (`name`);--> statement-breakpoint
CREATE TABLE `route_plans` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`folder_id` text,
	`points` text NOT NULL,
	`done` integer DEFAULT false NOT NULL,
	`visible` integer DEFAULT true NOT NULL,
	`created_at` text NOT NULL,
	`updated_at` text NOT NULL,
	FOREIGN KEY (`folder_id`) REFERENCES `route_folders`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "route_plans_done_check" CHECK("route_plans"."done" in (0, 1)),
	CONSTRAINT "route_plans_visible_check" CHECK("route_plans"."visible" in (0, 1))
);
--> statement-breakpoint
CREATE INDEX `route_plans_folder_id_index` ON `route_plans` (`folder_id`);--> statement-breakpoint
CREATE INDEX `route_plans_created_at_index` ON `route_plans` ("created_at" desc);