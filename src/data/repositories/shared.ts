import { isNull, type SQL } from 'drizzle-orm';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';

/** Rows that are not soft-deleted. */
export const live = (column: SQLiteColumn): SQL => isNull(column);

/** Error raised when an action needs a workout but another one is already in progress. */
export class ActiveSessionError extends Error {
  constructor(readonly sessionId: string) {
    super('A workout is already in progress. Finish or cancel it first.');
    this.name = 'ActiveSessionError';
  }
}
