import { sql } from 'drizzle-orm';
import { check, integer, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { REMINDER_KINDS, type ReminderKind } from '@/core/domain/enums';
import { inList } from './sqlUtil';

/** Device-only tables. These never synchronise. */

export type SyncState = 'idle' | 'syncing' | 'failed';

export const syncMetadata = sqliteTable('sync_metadata', {
  scope: text('scope').primaryKey().notNull(),
  lastPulledRev: integer('last_pulled_rev').notNull().default(0),
  lastSyncAt: integer('last_sync_at'),
  lastError: text('last_error'),
  state: text('state').$type<SyncState>().notNull().default('idle'),
});

/** Small key/value store for device state: rest timer, UI preferences, seed versions. */
export const appKv = sqliteTable('app_kv', {
  key: text('key').primaryKey().notNull(),
  value: text('value', { mode: 'json' }).notNull(),
  updatedAt: integer('updated_at').notNull(),
});

export const reminders = sqliteTable(
  'reminders',
  {
    id: text('id').primaryKey().notNull(),
    kind: text('kind').$type<ReminderKind>().notNull(),
    /** Bit mask of weekdays, bit 0 = Sunday ... bit 6 = Saturday. */
    weekdays: integer('weekdays').notNull(),
    hour: integer('hour').notNull(),
    minute: integer('minute').notNull(),
    templateId: text('template_id'),
    enabled: integer('enabled', { mode: 'boolean' }).notNull().default(true),
    notificationIds: text('notification_ids', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    createdAt: integer('created_at').notNull(),
    updatedAt: integer('updated_at').notNull(),
  },
  (t) => [
    check('reminders_kind', inList(t.kind, REMINDER_KINDS)),
    check('reminders_weekdays', sql`${t.weekdays} BETWEEN 0 AND 127`),
    check('reminders_hour', sql`${t.hour} BETWEEN 0 AND 23`),
    check('reminders_minute', sql`${t.minute} BETWEEN 0 AND 59`),
  ],
);
