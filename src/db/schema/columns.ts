import { integer, text } from 'drizzle-orm/sqlite-core';

/**
 * Primary key: client-generated UUID (v7 for new rows, v5 for deterministic rows).
 */
export const id = () => text('id').primaryKey().notNull();

/**
 * Columns present on every table that synchronises with the cloud.
 *
 *  created_at / updated_at  epoch milliseconds, set by the device. updated_at drives
 *                           last-write-wins conflict resolution.
 *  deleted_at               tombstone; synced rows are soft-deleted so deletions propagate.
 *  server_rev               last server revision this row was seen at (null = never synced).
 *  _dirty                   1 when the row has local changes not yet pushed.
 *
 * user_id is deliberately NOT stored locally: the device database belongs to a single
 * owner. The sync layer attaches user_id on push and Postgres RLS enforces it.
 */
export const syncColumns = () => ({
  createdAt: integer('created_at').notNull(),
  updatedAt: integer('updated_at').notNull(),
  deletedAt: integer('deleted_at'),
  serverRev: integer('server_rev'),
  dirty: integer('_dirty', { mode: 'boolean' }).notNull().default(true),
});
