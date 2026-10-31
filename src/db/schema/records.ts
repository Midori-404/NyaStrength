import { sql } from 'drizzle-orm';
import {
  check,
  index,
  integer,
  real,
  sqliteTable,
  text,
  uniqueIndex,
} from 'drizzle-orm/sqlite-core';

import { RECORD_TYPES, type RecordType } from '@/core/domain/enums';
import { id, syncColumns } from './columns';
import { exercises } from './exercises';
import { workoutSessionExercises, workoutSessions, workoutSets } from './sessions';
import { inList } from './sqlUtil';

/**
 * Personal records. Derived data: always rebuildable from workout_sets.
 * id = UUIDv5(source id + record type) so independent recomputation on two devices
 * produces the same row instead of duplicates.
 */
export const personalRecords = sqliteTable(
  'personal_records',
  {
    id: id(),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    sessionId: text('session_id')
      .notNull()
      .references(() => workoutSessions.id, { onDelete: 'cascade' }),
    sessionExerciseId: text('session_exercise_id').references(() => workoutSessionExercises.id, {
      onDelete: 'cascade',
    }),
    setId: text('set_id').references(() => workoutSets.id, { onDelete: 'cascade' }),
    recordType: text('record_type').$type<RecordType>().notNull(),
    value: real('value').notNull(),
    weightKg: real('weight_kg'),
    reps: integer('reps'),
    previousValue: real('previous_value'),
    achievedAt: integer('achieved_at').notNull(),
    ...syncColumns(),
  },
  (t) => [
    index('personal_records_lookup_idx').on(t.exerciseId, t.recordType, t.achievedAt),
    index('personal_records_session_idx').on(t.sessionId),
    index('personal_records_achieved_idx').on(t.achievedAt),
    check('personal_records_type', inList(t.recordType, RECORD_TYPES)),
  ],
);

/** Earned badges (first PR, workout-count milestones, streaks, strength clubs). */
export const userAchievements = sqliteTable(
  'user_achievements',
  {
    id: id(),
    badgeKey: text('badge_key').notNull(),
    achievedAt: integer('achieved_at').notNull(),
    sourceId: text('source_id'),
    ...syncColumns(),
  },
  (t) => [
    uniqueIndex('user_achievements_badge_unique').on(t.badgeKey),
    check('user_achievements_key_len', sql`length(${t.badgeKey}) BETWEEN 1 AND 64`),
  ],
);
