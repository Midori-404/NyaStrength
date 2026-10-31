/**
 * Applies bundled drizzle migrations (src/db/migrations/migrations.js).
 *
 * Mirrors drizzle's own SQLite migrator and uses the same bookkeeping table
 * (__drizzle_migrations). All pending migrations apply in ONE transaction: the schema either
 * upgrades completely or not at all.
 */
import { sql } from 'drizzle-orm';

import type { DatabaseGate } from './gate';
import type { Queryable } from './types';

export const MIGRATIONS_TABLE = '__drizzle_migrations';

export type MigrationBundle = {
  journal: { entries: { idx: number; when: number; tag: string; breakpoints: boolean }[] };
  migrations: Record<string, string>;
};

export type MigrationStep = { tag: string; statements: string[]; folderMillis: number };

export function readMigrations(bundle: MigrationBundle): MigrationStep[] {
  return bundle.journal.entries.map((entry) => {
    const key = `m${entry.idx.toString().padStart(4, '0')}`;
    const query = bundle.migrations[key];
    if (typeof query !== 'string') throw new Error(`Missing migration: ${entry.tag}`);
    return {
      tag: entry.tag,
      statements: query
        .split('--> statement-breakpoint')
        .map((s) => s.trim())
        .filter((s) => s.length > 0),
      folderMillis: entry.when,
    };
  });
}

/** Returns the tags of migrations applied by this call. */
export async function runMigrations(
  gate: DatabaseGate,
  bundle: MigrationBundle,
): Promise<string[]> {
  const steps = readMigrations(bundle);
  return gate.write(async (tx) => {
    await tx.run(
      sql.raw(
        `CREATE TABLE IF NOT EXISTS ${MIGRATIONS_TABLE} (id SERIAL PRIMARY KEY, hash text NOT NULL, created_at numeric)`,
      ),
    );
    const last = await tx.values<[number | string | null]>(
      sql.raw(`SELECT created_at FROM ${MIGRATIONS_TABLE} ORDER BY created_at DESC LIMIT 1`),
    );
    const lastValue = last[0]?.[0];
    const lastApplied = lastValue == null ? null : Number(lastValue);
    const pending = steps.filter((s) => lastApplied === null || lastApplied < s.folderMillis);
    for (const step of pending) {
      for (const statement of step.statements) await tx.run(sql.raw(statement));
      await tx.run(
        sql`INSERT INTO ${sql.identifier(MIGRATIONS_TABLE)} ("hash", "created_at") VALUES ('', ${step.folderMillis})`,
      );
    }
    return pending.map((s) => s.tag);
  });
}

export async function appliedMigrationCount(db: Queryable): Promise<number> {
  const rows = await db.values<[number]>(
    sql`SELECT count(*) FROM ${sql.identifier(MIGRATIONS_TABLE)}`,
  );
  return Number(rows[0]?.[0] ?? 0);
}
