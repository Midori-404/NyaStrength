import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import {
  NOTE_CATEGORIES,
  SESSION_STATUSES,
  SET_TYPES,
  UNIT_SYSTEMS,
  type NoteCategory,
  type SessionStatus,
  type SetType,
  type UnitSystem,
} from '@/core/domain/enums';
import { id, syncColumns } from './columns';
import { exercises } from './exercises';
import { workoutTemplateExercises, workoutTemplates } from './routines';
import { inList } from './sqlUtil';

/**
 * A performed (or in-progress) workout.
 * Duration = ended_at − started_at − total_paused_ms (− time since paused_at while paused).
 * total_* columns are a cache recomputed from workout_sets on finish and on every edit.
 */
export const workoutSessions = sqliteTable(
  'workout_sessions',
  {
    id: id(),
    templateId: text('template_id').references(() => workoutTemplates.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    status: text('status').$type<SessionStatus>().notNull().default('active'),
    startedAt: integer('started_at').notNull(),
    endedAt: integer('ended_at'),
    pausedAt: integer('paused_at'),
    totalPausedMs: integer('total_paused_ms').notNull().default(0),
    bodyweightKg: real('bodyweight_kg'),
    /**
     * Weight unit this workout was logged in (gyms differ: kg or lb plates). Weights are
     * always stored in kg; this only decides how they are shown and entered. Null for
     * workouts from before this existed: they use the profile's unit.
     */
    unit: text('unit').$type<UnitSystem>(),
    totalVolumeKg: real('total_volume_kg').notNull().default(0),
    totalSets: integer('total_sets').notNull().default(0),
    totalReps: integer('total_reps').notNull().default(0),
    ...syncColumns(),
  },
  (t) => [
    index('workout_sessions_started_idx').on(t.startedAt),
    index('workout_sessions_status_idx').on(t.status),
    index('workout_sessions_template_idx').on(t.templateId),
    check('workout_sessions_status', inList(t.status, SESSION_STATUSES)),
    check('workout_sessions_unit', sql`${t.unit} IS NULL OR ${inList(t.unit, UNIT_SYSTEMS)}`),
    check('workout_sessions_ended', sql`${t.endedAt} IS NULL OR ${t.endedAt} >= ${t.startedAt}`),
    check(
      'workout_sessions_completed_has_end',
      sql`${t.status} <> 'completed' OR ${t.endedAt} IS NOT NULL`,
    ),
    check('workout_sessions_paused', sql`${t.status} <> 'paused' OR ${t.pausedAt} IS NOT NULL`),
    check('workout_sessions_paused_ms', sql`${t.totalPausedMs} >= 0`),
    check('workout_sessions_name_len', sql`length(trim(${t.name})) BETWEEN 1 AND 100`),
  ],
);

export const workoutSessionExercises = sqliteTable(
  'workout_session_exercises',
  {
    id: id(),
    sessionId: text('session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    templateExerciseId: text('template_exercise_id').references(() => workoutTemplateExercises.id, {
      onDelete: 'set null',
    }),
    position: integer('position').notNull(),
    supersetGroupId: text('superset_group_id'),
    restSeconds: integer('rest_seconds'),
    skipped: integer('skipped', { mode: 'boolean' }).notNull().default(false),
    startedAt: integer('started_at'),
    completedAt: integer('completed_at'),
    ...syncColumns(),
  },
  (t) => [
    index('wse_session_idx').on(t.sessionId, t.position),
    index('wse_exercise_idx').on(t.exerciseId),
    check('wse_position', sql`${t.position} >= 0`),
    check('wse_rest', sql`${t.restSeconds} IS NULL OR ${t.restSeconds} BETWEEN 0 AND 3600`),
  ],
);

export const workoutSets = sqliteTable(
  'workout_sets',
  {
    id: id(),
    sessionExerciseId: text('session_exercise_id')
      .notNull()
      .references(() => workoutSessionExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    setType: text('set_type').$type<SetType>().notNull().default('working'),
    weightKg: real('weight_kg'),
    reps: integer('reps'),
    durationSeconds: integer('duration_seconds'),
    rir: integer('rir'),
    rpe: real('rpe'),
    isCompleted: integer('is_completed', { mode: 'boolean' }).notNull().default(false),
    completedAt: integer('completed_at'),
    targetRepsMin: integer('target_reps_min'),
    targetRepsMax: integer('target_reps_max'),
    targetWeightKg: real('target_weight_kg'),
    ...syncColumns(),
  },
  (t) => [
    index('workout_sets_parent_idx').on(t.sessionExerciseId, t.position),
    index('workout_sets_completed_idx').on(t.completedAt),
    check('workout_sets_set_type', inList(t.setType, SET_TYPES)),
    check('workout_sets_position', sql`${t.position} >= 0`),
    check('workout_sets_weight', sql`${t.weightKg} IS NULL OR ${t.weightKg} BETWEEN 0 AND 2000`),
    check('workout_sets_reps', sql`${t.reps} IS NULL OR ${t.reps} BETWEEN 0 AND 1000`),
    check(
      'workout_sets_duration',
      sql`${t.durationSeconds} IS NULL OR ${t.durationSeconds} BETWEEN 0 AND 86400`,
    ),
    check('workout_sets_rir', sql`${t.rir} IS NULL OR ${t.rir} BETWEEN 0 AND 10`),
    check(
      'workout_sets_rpe',
      sql`${t.rpe} IS NULL OR (${t.rpe} BETWEEN 1 AND 10 AND ${t.rpe} * 2 = CAST(${t.rpe} * 2 AS INTEGER))`,
    ),
    check('workout_sets_completed_at', sql`${t.isCompleted} = 0 OR ${t.completedAt} IS NOT NULL`),
  ],
);

export const workoutNotes = sqliteTable(
  'workout_notes',
  {
    id: id(),
    sessionId: text('session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    sessionExerciseId: text('session_exercise_id').references(() => workoutSessionExercises.id, {
      onDelete: 'cascade',
    }),
    category: text('category').$type<NoteCategory>().notNull().default('general'),
    body: text('body').notNull(),
    ...syncColumns(),
  },
  (t) => [
    index('workout_notes_session_idx').on(t.sessionId),
    index('workout_notes_category_idx').on(t.category),
    check('workout_notes_category', inList(t.category, NOTE_CATEGORIES)),
    check('workout_notes_body_len', sql`length(${t.body}) BETWEEN 1 AND 5000`),
  ],
);
