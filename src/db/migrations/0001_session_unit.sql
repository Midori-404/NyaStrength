-- Per-workout weight unit. Hand-written: drizzle-kit generated a table rebuild here, which
-- (inside the app's migration transaction, where PRAGMA foreign_keys can't be turned off)
-- would cascade-delete every workout's exercises and sets, and copied a column that didn't
-- exist yet. ADD COLUMN keeps every row in place. tests/data/migrationUpgrade.test.ts checks it.
ALTER TABLE `workout_sessions` ADD COLUMN `unit` text CONSTRAINT "workout_sessions_unit" CHECK("unit" IS NULL OR "unit" IN ('kg', 'lb'));
