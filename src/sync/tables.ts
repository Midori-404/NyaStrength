/**
 * Which local tables synchronise, in parent-before-child order, and how a row converts
 * between SQLite (camelCase properties, epoch-ms times) and the wire / Postgres format
 * (snake_case columns, ISO-8601 timestamps, no local-only columns).
 */
import { eq, getTableColumns, type SQL } from 'drizzle-orm';
import type { SQLiteColumn, SQLiteTable } from 'drizzle-orm/sqlite-core';

import type { TableName } from '@/data/events';
import {
  bodyMetricTypes,
  bodyMetrics,
  exerciseFavorites,
  exercises,
  profile,
  workoutNotes,
  workoutPrograms,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from '@/db/schema';
import { PROFILE_ID } from '@/db/seed/builtins';

export type WireRow = Record<string, unknown>;

export type SyncTableSpec = {
  /** Local table name (also the change-bus name). */
  local: TableName;
  /** Table name in Postgres. */
  remote: string;
  table: SQLiteTable;
  /** Extra condition for rows that may be pushed (built-ins are app data, never pushed). */
  pushable?: SQL;
};

type Columns = Record<string, SQLiteColumn>;
const cols = (t: SQLiteTable) => getTableColumns(t) as unknown as Columns;

/** Columns that exist only on the device. */
export const LOCAL_ONLY_COLUMNS = new Set(['_dirty', 'server_rev', 'is_builtin']);

/** Parent before child: the order rows are pushed in. */
export const SYNC_TABLES: readonly SyncTableSpec[] = [
  { local: 'profile', remote: 'profiles', table: profile },
  {
    local: 'exercises',
    remote: 'exercises',
    table: exercises,
    pushable: eq(exercises.isBuiltin, false),
  },
  { local: 'exercise_favorites', remote: 'exercise_favorites', table: exerciseFavorites },
  { local: 'workout_programs', remote: 'workout_programs', table: workoutPrograms },
  { local: 'workout_templates', remote: 'workout_templates', table: workoutTemplates },
  {
    local: 'workout_template_exercises',
    remote: 'workout_template_exercises',
    table: workoutTemplateExercises,
  },
  { local: 'workout_template_sets', remote: 'workout_template_sets', table: workoutTemplateSets },
  { local: 'workout_sessions', remote: 'workout_sessions', table: workoutSessions },
  {
    local: 'workout_session_exercises',
    remote: 'workout_session_exercises',
    table: workoutSessionExercises,
  },
  { local: 'workout_sets', remote: 'workout_sets', table: workoutSets },
  { local: 'workout_notes', remote: 'workout_notes', table: workoutNotes },
  {
    local: 'body_metric_types',
    remote: 'body_metric_types',
    table: bodyMetricTypes,
    pushable: eq(bodyMetricTypes.isBuiltin, false),
  },
  { local: 'body_metrics', remote: 'body_metrics', table: bodyMetrics },
];

export const SPEC_BY_REMOTE = new Map(SYNC_TABLES.map((s) => [s.remote, s]));

/** Integer columns named *_at hold epoch milliseconds locally and timestamptz remotely. */
export function isTimeColumn(column: SQLiteColumn): boolean {
  return column.columnType === 'SQLiteInteger' && column.name.endsWith('_at');
}

/** Wire column names for a table (what Postgres stores, minus user_id and server_rev). */
export function wireColumns(spec: SyncTableSpec): string[] {
  return Object.values(cols(spec.table))
    .map((c) => c.name)
    .filter((n) => !LOCAL_ONLY_COLUMNS.has(n));
}

function iso(ms: unknown): string | null {
  if (ms === null || ms === undefined) return null;
  return new Date(Number(ms)).toISOString();
}

function ms(value: unknown): number | null {
  if (value === null || value === undefined) return null;
  const t = Date.parse(String(value));
  if (!Number.isFinite(t)) throw new Error(`Invalid timestamp from server: ${String(value)}`);
  return t;
}

/** Local row (drizzle select result) → wire row. */
export function toWire(spec: SyncTableSpec, row: Record<string, unknown>, userId: string): WireRow {
  const out: WireRow = {};
  for (const [prop, column] of Object.entries(cols(spec.table))) {
    if (LOCAL_ONLY_COLUMNS.has(column.name)) continue;
    const value = row[prop];
    out[column.name] = isTimeColumn(column) ? iso(value) : (value ?? null);
  }
  if (spec.local === 'profile') out.id = userId;
  return out;
}

/** Wire row → values for a local insert (marked clean, with its server revision). */
export function fromWire(spec: SyncTableSpec, row: WireRow): Record<string, unknown> {
  const out: Record<string, unknown> = {};
  for (const [prop, column] of Object.entries(cols(spec.table))) {
    if (column.name === '_dirty') out[prop] = false;
    else if (column.name === 'server_rev') out[prop] = Number(row.server_rev ?? 0);
    else if (column.name === 'is_builtin') out[prop] = false;
    else if (column.name in row) {
      const value = row[column.name];
      out[prop] = isTimeColumn(column) ? ms(value) : value;
    }
    // Columns the server doesn't know (newer app version) keep their local default.
  }
  if (spec.local === 'profile') out.id = PROFILE_ID;
  return out;
}
