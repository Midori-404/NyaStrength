/**
 * On-device database connection (expo-sqlite), opened once per app process.
 * Opened asynchronously; all access then goes through the DatabaseGate.
 */
import { openDatabaseAsync } from 'expo-sqlite';

import { CONNECTION_PRAGMAS } from './bootstrap';
import { createExpoTransport } from './expoTransport';
import { createGate, type DatabaseGate } from './gate';
import { createDrizzle } from './transport';

export const DATABASE_NAME = 'nyastrength.db';

let pending: Promise<DatabaseGate> | null = null;

export function openAppDatabase(): Promise<DatabaseGate> {
  if (!pending) {
    pending = (async () => {
      const sqlite = await openDatabaseAsync(DATABASE_NAME);
      for (const pragma of CONNECTION_PRAGMAS) await sqlite.execAsync(pragma);
      return createGate(createDrizzle(createExpoTransport(sqlite)));
    })();
    // Allow a retry after a failed open instead of caching the rejection forever.
    pending.catch(() => {
      pending = null;
    });
  }
  return pending;
}
