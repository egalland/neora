CREATE TABLE `libraries` (
	`owner` text PRIMARY KEY NOT NULL,
	`revision` integer NOT NULL,
	`settings` text NOT NULL
);
--> statement-breakpoint
CREATE TABLE `snapshots` (
	`id` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`site` text NOT NULL,
	`label` text NOT NULL,
	`created` integer NOT NULL,
	`bytes` integer NOT NULL,
	`counts` text NOT NULL
);
