import type { DatabaseGate } from './gate';
import { runMigrations, type MigrationBundle } from './migrate';
import { seedDatabase } from './seed/seed';

/**
 * PRAGMAs applied to every connection (outside any transaction).
 *  - foreign_keys: SQLite ignores FK constraints unless enabled per connection.
 *  - journal_mode WAL: crash-safe; readers don't block the writer.
 *  - synchronous NORMAL: durable in WAL mode across app crashes (an OS crash can lose
 *    only the last transaction), much faster than FULL.
 */
export const CONNECTION_PRAGMAS = [
  'PRAGMA journal_mode = WAL',
  'PRAGMA foreign_keys = ON',
  'PRAGMA synchronous = NORMAL',
  'PRAGMA busy_timeout = 5000',
];

/** Migrate the schema then seed built-in data. Idempotent; safe on every launch. */
export async function initializeDatabase(
  gate: DatabaseGate,
  bundle: MigrationBundle,
  now: number,
): Promise<void> {
  await runMigrations(gate, bundle);
  await seedDatabase(gate, now);
}
