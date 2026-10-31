import { drizzle } from 'drizzle-orm/sqlite-proxy';

import * as schema from './schema';
import type { Queryable } from './types';

export type QueryMethod = 'run' | 'all' | 'values' | 'get';

/**
 * Executes one SQL statement. Contract (drizzle sqlite-proxy):
 *  - 'run'             → rows ignored
 *  - 'all' / 'values'  → rows = array of row VALUE arrays (column order of the SELECT)
 *  - 'get'             → rows = ONE row value array, or undefined when no row matched
 */
export type SqlTransport = (
  sql: string,
  params: unknown[],
  method: QueryMethod,
) => Promise<{ rows: unknown }>;

export function createDrizzle(transport: SqlTransport): Queryable {
  // drizzle's callback type uses any[]; our transport is the stricter unknown[] version.
  return drizzle(transport as never, { schema }) as unknown as Queryable;
}
