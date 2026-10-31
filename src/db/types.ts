import type { BaseSQLiteDatabase } from 'drizzle-orm/sqlite-core';
import type { SqliteRemoteResult } from 'drizzle-orm/sqlite-proxy';

import type * as schema from './schema';

export type Schema = typeof schema;

/**
 * Asynchronous drizzle database (sqlite-proxy driver). The same driver runs on device
 * (transport = expo-sqlite async API, executed on a native background thread) and in tests
 * (transport = better-sqlite3). Transactions are also this type.
 */
export type Queryable = BaseSQLiteDatabase<'async', SqliteRemoteResult, Schema>;

/** Injected clock so tests control time. Returns epoch milliseconds. */
export type Clock = () => number;
export const systemClock: Clock = () => Date.now();
