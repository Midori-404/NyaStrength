import type { SQLiteBindValue, SQLiteDatabase } from 'expo-sqlite';

import type { SqlTransport } from './transport';

/**
 * SqlTransport over expo-sqlite's ASYNC API. On iOS/Android the work runs on a native
 * background thread, so even large analytics queries never block the UI. Works on web too.
 */
export function createExpoTransport(sqlite: SQLiteDatabase): SqlTransport {
  return async (sql, params, method) => {
    const bind = params as SQLiteBindValue[];
    if (method === 'run') {
      await sqlite.runAsync(sql, bind);
      return { rows: [] };
    }
    const statement = await sqlite.prepareAsync(sql);
    try {
      const result = await statement.executeForRawResultAsync(bind);
      const rows = await result.getAllAsync();
      return { rows: method === 'get' ? rows[0] : rows };
    } finally {
      await statement.finalizeAsync();
    }
  };
}
