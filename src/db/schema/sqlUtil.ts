import { sql, type SQL } from 'drizzle-orm';

/** Build `col IN ('a','b',...)` for CHECK constraints from a readonly enum tuple. */
export function inList(column: SQL | { name: string }, values: readonly string[]): SQL {
  const list = values.map((v) => `'${v.replace(/'/g, "''")}'`).join(', ');
  return sql`${column} IN (${sql.raw(list)})`;
}
