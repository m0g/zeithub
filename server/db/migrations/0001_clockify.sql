CREATE TABLE `time_entries` (
	`id` integer PRIMARY KEY AUTOINCREMENT NOT NULL,
	`user_id` integer NOT NULL,
	`project_id` integer NOT NULL,
	`clockify_id` text NOT NULL,
	`description` text DEFAULT '' NOT NULL,
	`start` text NOT NULL,
	`end` text NOT NULL,
	`duration_seconds` integer NOT NULL,
	`billable` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`user_id`) REFERENCES `users`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`project_id`) REFERENCES `projects`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE INDEX `time_entries_project_id_idx` ON `time_entries` (`project_id`,`start`);--> statement-breakpoint
CREATE UNIQUE INDEX `time_entries_user_clockify_unique` ON `time_entries` (`user_id`,`clockify_id`);--> statement-breakpoint
ALTER TABLE `projects` ADD `clockify_workspace_id` text;--> statement-breakpoint
ALTER TABLE `projects` ADD `clockify_project_id` text;--> statement-breakpoint
CREATE UNIQUE INDEX `projects_user_clockify_unique` ON `projects` (`user_id`,`clockify_project_id`);--> statement-breakpoint
ALTER TABLE `users` ADD `clockify_api_key` text;