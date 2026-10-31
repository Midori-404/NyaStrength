/**
 * In-memory SQLite (better-sqlite3) behind the SAME async drizzle driver, gate, migrations and
 * seed the app uses. Only the transport differs from the device.
 */
import Database from 'better-sqlite3';

import { CONNECTION_PRAGMAS, initializeDatabase } from '@/db/bootstrap';
import { createGate, type DatabaseGate } from '@/db/gate';
import type { MigrationBundle } from '@/db/migrate';
import migrations from '@/db/migrations/migrations';
import { createDrizzle, type SqlTransport } from '@/db/transport';
import type { Queryable } from '@/db/types';

export const TEST_NOW = Date.UTC(2026, 9, 31, 12, 0, 0);
export const bundle = migrations as MigrationBundle;

export type TestDb = { sqlite: Database.Database; db: Queryable; gate: DatabaseGate };

/** SqlTransport over better-sqlite3, honouring the sqlite-proxy row contract. */
export function createBetterSqliteTransport(sqlite: Database.Database): SqlTransport {
  return async (sql, params, method) => {
    const statement = sqlite.prepare(sql);
    if (method === 'run') {
      statement.run(...params);
      return { rows: [] };
    }
    statement.raw(true);
    if (method === 'get') return { rows: statement.get(...params) };
    return { rows: statement.all(...params) };
  };
}

export function createRawTestDb(): TestDb {
  const sqlite = new Database(':memory:');
  // WAL is a no-op for :memory: databases; the other pragmas apply.
  for (const pragma of CONNECTION_PRAGMAS) sqlite.exec(pragma);
  const db = createDrizzle(createBetterSqliteTransport(sqlite));
  return { sqlite, db, gate: createGate(db) };
}

export async function createTestDb(now = TEST_NOW): Promise<TestDb> {
  const handle = createRawTestDb();
  await initializeDatabase(handle.gate, bundle, now);
  return handle;
}
