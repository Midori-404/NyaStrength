CREATE TABLE `profile` (
	`id` text PRIMARY KEY NOT NULL,
	`display_name` text,
	`unit_system` text DEFAULT 'kg' NOT NULL,
	`height_cm` real,
	`birth_year` integer,
	`default_rest_seconds` integer DEFAULT 120 NOT NULL,
	`e1rm_formula` text DEFAULT 'epley' NOT NULL,
	`suggestions_enabled` integer DEFAULT true NOT NULL,
	`week_starts_on` integer DEFAULT 1 NOT NULL,
	`equipment` text NOT NULL,
	`training_prefs` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	CONSTRAINT "profile_unit_system" CHECK("profile"."unit_system" IN ('kg', 'lb')),
	CONSTRAINT "profile_e1rm_formula" CHECK("profile"."e1rm_formula" IN ('epley', 'brzycki')),
	CONSTRAINT "profile_height" CHECK("profile"."height_cm" IS NULL OR ("profile"."height_cm" BETWEEN 50 AND 300)),
	CONSTRAINT "profile_rest" CHECK("profile"."default_rest_seconds" BETWEEN 0 AND 3600),
	CONSTRAINT "profile_week_start" CHECK("profile"."week_starts_on" IN (0, 1, 6))
);
--> statement-breakpoint
CREATE TABLE `exercise_favorites` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercise_favorites_exercise_unique` ON `exercise_favorites` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`is_builtin` integer DEFAULT false NOT NULL,
	`slug` text NOT NULL,
	`name` text NOT NULL,
	`primary_muscle` text NOT NULL,
	`secondary_muscles` text DEFAULT '[]' NOT NULL,
	`equipment` text NOT NULL,
	`category` text NOT NULL,
	`movement_pattern` text NOT NULL,
	`load_type` text DEFAULT 'weight_reps' NOT NULL,
	`instructions` text DEFAULT '[]' NOT NULL,
	`image_key` text,
	`is_unilateral` integer DEFAULT false NOT NULL,
	`increment_kg` real,
	`archived_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	CONSTRAINT "exercises_primary_muscle" CHECK("exercises"."primary_muscle" IN ('chest', 'back', 'shoulders', 'biceps', 'triceps', 'forearms', 'quadriceps', 'hamstrings', 'glutes', 'calves', 'abdominals', 'obliques', 'lower_back')),
	CONSTRAINT "exercises_equipment" CHECK("exercises"."equipment" IN ('barbell', 'dumbbell', 'machine', 'cable', 'smith_machine', 'bodyweight', 'resistance_band', 'kettlebell', 'other')),
	CONSTRAINT "exercises_category" CHECK("exercises"."category" IN ('compound', 'isolation')),
	CONSTRAINT "exercises_movement_pattern" CHECK("exercises"."movement_pattern" IN ('horizontal_push', 'vertical_push', 'horizontal_pull', 'vertical_pull', 'squat', 'hinge', 'lunge', 'carry', 'core', 'isolation', 'olympic')),
	CONSTRAINT "exercises_load_type" CHECK("exercises"."load_type" IN ('weight_reps', 'bodyweight_reps', 'weighted_bodyweight', 'assisted_bodyweight', 'duration')),
	CONSTRAINT "exercises_name_len" CHECK(length(trim("exercises"."name")) BETWEEN 1 AND 100),
	CONSTRAINT "exercises_increment" CHECK("exercises"."increment_kg" IS NULL OR "exercises"."increment_kg" > 0)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `exercises_slug_unique` ON `exercises` (`slug`);--> statement-breakpoint
CREATE INDEX `exercises_name_idx` ON `exercises` (`name`);--> statement-breakpoint
CREATE INDEX `exercises_primary_muscle_idx` ON `exercises` (`primary_muscle`);--> statement-breakpoint
CREATE INDEX `exercises_equipment_idx` ON `exercises` (`equipment`);--> statement-breakpoint
CREATE TABLE `workout_programs` (
	`id` text PRIMARY KEY NOT NULL,
	`name` text NOT NULL,
	`split_type` text DEFAULT 'custom' NOT NULL,
	`notes` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	CONSTRAINT "workout_programs_split_type" CHECK("workout_programs"."split_type" IN ('ppl', 'upper_lower', 'full_body', 'bro_split', 'custom')),
	CONSTRAINT "workout_programs_name_len" CHECK(length(trim("workout_programs"."name")) BETWEEN 1 AND 100)
);
--> statement-breakpoint
CREATE TABLE `workout_template_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`superset_group_id` text,
	`rest_seconds` integer,
	`instructions` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `workout_templates`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict,
	CONSTRAINT "wte_position" CHECK("workout_template_exercises"."position" >= 0),
	CONSTRAINT "wte_rest" CHECK("workout_template_exercises"."rest_seconds" IS NULL OR "workout_template_exercises"."rest_seconds" BETWEEN 0 AND 3600)
);
--> statement-breakpoint
CREATE INDEX `workout_template_exercises_template_idx` ON `workout_template_exercises` (`template_id`,`position`);--> statement-breakpoint
CREATE INDEX `workout_template_exercises_exercise_idx` ON `workout_template_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `workout_template_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`template_exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`set_type` text DEFAULT 'working' NOT NULL,
	`target_reps_min` integer,
	`target_reps_max` integer,
	`target_weight_kg` real,
	`target_duration_seconds` integer,
	`target_rir` integer,
	`target_rpe` real,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`template_exercise_id`) REFERENCES `workout_template_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "wts_set_type" CHECK("workout_template_sets"."set_type" IN ('warmup', 'working', 'dropset', 'failure')),
	CONSTRAINT "wts_position" CHECK("workout_template_sets"."position" >= 0),
	CONSTRAINT "wts_reps" CHECK(("workout_template_sets"."target_reps_min" IS NULL OR "workout_template_sets"."target_reps_min" BETWEEN 0 AND 1000) AND ("workout_template_sets"."target_reps_max" IS NULL OR "workout_template_sets"."target_reps_max" BETWEEN 0 AND 1000) AND ("workout_template_sets"."target_reps_min" IS NULL OR "workout_template_sets"."target_reps_max" IS NULL OR "workout_template_sets"."target_reps_min" <= "workout_template_sets"."target_reps_max")),
	CONSTRAINT "wts_weight" CHECK("workout_template_sets"."target_weight_kg" IS NULL OR "workout_template_sets"."target_weight_kg" BETWEEN 0 AND 2000),
	CONSTRAINT "wts_duration" CHECK("workout_template_sets"."target_duration_seconds" IS NULL OR "workout_template_sets"."target_duration_seconds" BETWEEN 0 AND 86400),
	CONSTRAINT "wts_rir" CHECK("workout_template_sets"."target_rir" IS NULL OR "workout_template_sets"."target_rir" BETWEEN 0 AND 10),
	CONSTRAINT "wts_rpe" CHECK("workout_template_sets"."target_rpe" IS NULL OR ("workout_template_sets"."target_rpe" BETWEEN 1 AND 10 AND "workout_template_sets"."target_rpe" * 2 = CAST("workout_template_sets"."target_rpe" * 2 AS INTEGER)))
);
--> statement-breakpoint
CREATE INDEX `workout_template_sets_parent_idx` ON `workout_template_sets` (`template_exercise_id`,`position`);--> statement-breakpoint
CREATE TABLE `workout_templates` (
	`id` text PRIMARY KEY NOT NULL,
	`program_id` text,
	`name` text NOT NULL,
	`day_label` text,
	`notes` text,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`program_id`) REFERENCES `workout_programs`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "workout_templates_name_len" CHECK(length(trim("workout_templates"."name")) BETWEEN 1 AND 100)
);
--> statement-breakpoint
CREATE INDEX `workout_templates_program_idx` ON `workout_templates` (`program_id`,`sort_order`);--> statement-breakpoint
CREATE TABLE `workout_notes` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`session_exercise_id` text,
	`category` text DEFAULT 'general' NOT NULL,
	`body` text NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `workout_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "workout_notes_category" CHECK("workout_notes"."category" IN ('performance', 'fatigue', 'technique', 'injury', 'general')),
	CONSTRAINT "workout_notes_body_len" CHECK(length("workout_notes"."body") BETWEEN 1 AND 5000)
);
--> statement-breakpoint
CREATE INDEX `workout_notes_session_idx` ON `workout_notes` (`session_id`);--> statement-breakpoint
CREATE INDEX `workout_notes_category_idx` ON `workout_notes` (`category`);--> statement-breakpoint
CREATE TABLE `workout_session_exercises` (
	`id` text PRIMARY KEY NOT NULL,
	`session_id` text NOT NULL,
	`exercise_id` text NOT NULL,
	`template_exercise_id` text,
	`position` integer NOT NULL,
	`superset_group_id` text,
	`rest_seconds` integer,
	`skipped` integer DEFAULT false NOT NULL,
	`started_at` integer,
	`completed_at` integer,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`session_id`) REFERENCES `workout_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE restrict,
	FOREIGN KEY (`template_exercise_id`) REFERENCES `workout_template_exercises`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "wse_position" CHECK("workout_session_exercises"."position" >= 0),
	CONSTRAINT "wse_rest" CHECK("workout_session_exercises"."rest_seconds" IS NULL OR "workout_session_exercises"."rest_seconds" BETWEEN 0 AND 3600)
);
--> statement-breakpoint
CREATE INDEX `wse_session_idx` ON `workout_session_exercises` (`session_id`,`position`);--> statement-breakpoint
CREATE INDEX `wse_exercise_idx` ON `workout_session_exercises` (`exercise_id`);--> statement-breakpoint
CREATE TABLE `workout_sessions` (
	`id` text PRIMARY KEY NOT NULL,
	`template_id` text,
	`name` text NOT NULL,
	`status` text DEFAULT 'active' NOT NULL,
	`started_at` integer NOT NULL,
	`ended_at` integer,
	`paused_at` integer,
	`total_paused_ms` integer DEFAULT 0 NOT NULL,
	`bodyweight_kg` real,
	`total_volume_kg` real DEFAULT 0 NOT NULL,
	`total_sets` integer DEFAULT 0 NOT NULL,
	`total_reps` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`template_id`) REFERENCES `workout_templates`(`id`) ON UPDATE no action ON DELETE set null,
	CONSTRAINT "workout_sessions_status" CHECK("workout_sessions"."status" IN ('active', 'paused', 'completed')),
	CONSTRAINT "workout_sessions_ended" CHECK("workout_sessions"."ended_at" IS NULL OR "workout_sessions"."ended_at" >= "workout_sessions"."started_at"),
	CONSTRAINT "workout_sessions_completed_has_end" CHECK("workout_sessions"."status" <> 'completed' OR "workout_sessions"."ended_at" IS NOT NULL),
	CONSTRAINT "workout_sessions_paused" CHECK("workout_sessions"."status" <> 'paused' OR "workout_sessions"."paused_at" IS NOT NULL),
	CONSTRAINT "workout_sessions_paused_ms" CHECK("workout_sessions"."total_paused_ms" >= 0),
	CONSTRAINT "workout_sessions_name_len" CHECK(length(trim("workout_sessions"."name")) BETWEEN 1 AND 100)
);
--> statement-breakpoint
CREATE INDEX `workout_sessions_started_idx` ON `workout_sessions` (`started_at`);--> statement-breakpoint
CREATE INDEX `workout_sessions_status_idx` ON `workout_sessions` (`status`);--> statement-breakpoint
CREATE INDEX `workout_sessions_template_idx` ON `workout_sessions` (`template_id`);--> statement-breakpoint
CREATE TABLE `workout_sets` (
	`id` text PRIMARY KEY NOT NULL,
	`session_exercise_id` text NOT NULL,
	`position` integer NOT NULL,
	`set_type` text DEFAULT 'working' NOT NULL,
	`weight_kg` real,
	`reps` integer,
	`duration_seconds` integer,
	`rir` integer,
	`rpe` real,
	`is_completed` integer DEFAULT false NOT NULL,
	`completed_at` integer,
	`target_reps_min` integer,
	`target_reps_max` integer,
	`target_weight_kg` real,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "workout_sets_set_type" CHECK("workout_sets"."set_type" IN ('warmup', 'working', 'dropset', 'failure')),
	CONSTRAINT "workout_sets_position" CHECK("workout_sets"."position" >= 0),
	CONSTRAINT "workout_sets_weight" CHECK("workout_sets"."weight_kg" IS NULL OR "workout_sets"."weight_kg" BETWEEN 0 AND 2000),
	CONSTRAINT "workout_sets_reps" CHECK("workout_sets"."reps" IS NULL OR "workout_sets"."reps" BETWEEN 0 AND 1000),
	CONSTRAINT "workout_sets_duration" CHECK("workout_sets"."duration_seconds" IS NULL OR "workout_sets"."duration_seconds" BETWEEN 0 AND 86400),
	CONSTRAINT "workout_sets_rir" CHECK("workout_sets"."rir" IS NULL OR "workout_sets"."rir" BETWEEN 0 AND 10),
	CONSTRAINT "workout_sets_rpe" CHECK("workout_sets"."rpe" IS NULL OR ("workout_sets"."rpe" BETWEEN 1 AND 10 AND "workout_sets"."rpe" * 2 = CAST("workout_sets"."rpe" * 2 AS INTEGER))),
	CONSTRAINT "workout_sets_completed_at" CHECK("workout_sets"."is_completed" = 0 OR "workout_sets"."completed_at" IS NOT NULL)
);
--> statement-breakpoint
CREATE INDEX `workout_sets_parent_idx` ON `workout_sets` (`session_exercise_id`,`position`);--> statement-breakpoint
CREATE INDEX `workout_sets_completed_idx` ON `workout_sets` (`completed_at`);--> statement-breakpoint
CREATE TABLE `personal_records` (
	`id` text PRIMARY KEY NOT NULL,
	`exercise_id` text NOT NULL,
	`session_id` text NOT NULL,
	`session_exercise_id` text,
	`set_id` text,
	`record_type` text NOT NULL,
	`value` real NOT NULL,
	`weight_kg` real,
	`reps` integer,
	`previous_value` real,
	`achieved_at` integer NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`exercise_id`) REFERENCES `exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_id`) REFERENCES `workout_sessions`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`session_exercise_id`) REFERENCES `workout_session_exercises`(`id`) ON UPDATE no action ON DELETE cascade,
	FOREIGN KEY (`set_id`) REFERENCES `workout_sets`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "personal_records_type" CHECK("personal_records"."record_type" IN ('max_weight', 'reps_at_weight', 'e1rm', 'session_volume'))
);
--> statement-breakpoint
CREATE INDEX `personal_records_lookup_idx` ON `personal_records` (`exercise_id`,`record_type`,`achieved_at`);--> statement-breakpoint
CREATE INDEX `personal_records_session_idx` ON `personal_records` (`session_id`);--> statement-breakpoint
CREATE INDEX `personal_records_achieved_idx` ON `personal_records` (`achieved_at`);--> statement-breakpoint
CREATE TABLE `user_achievements` (
	`id` text PRIMARY KEY NOT NULL,
	`badge_key` text NOT NULL,
	`achieved_at` integer NOT NULL,
	`source_id` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	CONSTRAINT "user_achievements_key_len" CHECK(length("user_achievements"."badge_key") BETWEEN 1 AND 64)
);
--> statement-breakpoint
CREATE UNIQUE INDEX `user_achievements_badge_unique` ON `user_achievements` (`badge_key`);--> statement-breakpoint
CREATE TABLE `body_metric_types` (
	`id` text PRIMARY KEY NOT NULL,
	`is_builtin` integer DEFAULT false NOT NULL,
	`key` text,
	`name` text NOT NULL,
	`kind` text NOT NULL,
	`sort_order` integer DEFAULT 0 NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	CONSTRAINT "body_metric_types_kind" CHECK("body_metric_types"."kind" IN ('mass', 'length', 'percent', 'other')),
	CONSTRAINT "body_metric_types_name_len" CHECK(length(trim("body_metric_types"."name")) BETWEEN 1 AND 60)
);
--> statement-breakpoint
CREATE TABLE `body_metrics` (
	`id` text PRIMARY KEY NOT NULL,
	`type_id` text NOT NULL,
	`value` real NOT NULL,
	`measured_at` integer NOT NULL,
	`note` text,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	`deleted_at` integer,
	`server_rev` integer,
	`_dirty` integer DEFAULT true NOT NULL,
	FOREIGN KEY (`type_id`) REFERENCES `body_metric_types`(`id`) ON UPDATE no action ON DELETE cascade,
	CONSTRAINT "body_metrics_value" CHECK("body_metrics"."value" >= 0 AND "body_metrics"."value" < 100000)
);
--> statement-breakpoint
CREATE INDEX `body_metrics_type_time_idx` ON `body_metrics` (`type_id`,`measured_at`);--> statement-breakpoint
CREATE TABLE `app_kv` (
	`key` text PRIMARY KEY NOT NULL,
	`value` text NOT NULL,
	`updated_at` integer NOT NULL
);
--> statement-breakpoint
CREATE TABLE `reminders` (
	`id` text PRIMARY KEY NOT NULL,
	`kind` text NOT NULL,
	`weekdays` integer NOT NULL,
	`hour` integer NOT NULL,
	`minute` integer NOT NULL,
	`template_id` text,
	`enabled` integer DEFAULT true NOT NULL,
	`notification_ids` text DEFAULT '[]' NOT NULL,
	`created_at` integer NOT NULL,
	`updated_at` integer NOT NULL,
	CONSTRAINT "reminders_kind" CHECK("reminders"."kind" IN ('scheduled_workout', 'consistency')),
	CONSTRAINT "reminders_weekdays" CHECK("reminders"."weekdays" BETWEEN 0 AND 127),
	CONSTRAINT "reminders_hour" CHECK("reminders"."hour" BETWEEN 0 AND 23),
	CONSTRAINT "reminders_minute" CHECK("reminders"."minute" BETWEEN 0 AND 59)
);
--> statement-breakpoint
CREATE TABLE `sync_metadata` (
	`scope` text PRIMARY KEY NOT NULL,
	`last_pulled_rev` integer DEFAULT 0 NOT NULL,
	`last_sync_at` integer,
	`last_error` text,
	`state` text DEFAULT 'idle' NOT NULL
);
