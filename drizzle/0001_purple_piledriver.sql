CREATE TABLE `sync_states` (
	`key` text PRIMARY KEY NOT NULL,
	`owner` text NOT NULL,
	`site` text NOT NULL,
	`snapshot` text NOT NULL,
	`digest` text NOT NULL,
	`checked` integer NOT NULL,
	`changed` integer NOT NULL,
	`total` integer NOT NULL
);
