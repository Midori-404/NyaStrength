import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { SET_TYPES, SPLIT_TYPES, type SetType, type SplitType } from '@/core/domain/enums';
import { id, syncColumns } from './columns';
import { exercises } from './exercises';
import { inList } from './sqlUtil';

/** A training split / program that groups routines (e.g. "PPL – 6 day"). */
export const workoutPrograms = sqliteTable(
  'workout_programs',
  {
    id: id(),
    name: text('name').notNull(),
    splitType: text('split_type').$type<SplitType>().notNull().default('custom'),
    notes: text('notes'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...syncColumns(),
  },
  (t) => [
    check('workout_programs_split_type', inList(t.splitType, SPLIT_TYPES)),
    check('workout_programs_name_len', sql`length(trim(${t.name})) BETWEEN 1 AND 100`),
  ],
);

/** A routine (workout template), e.g. "Push A". */
export const workoutTemplates = sqliteTable(
  'workout_templates',
  {
    id: id(),
    programId: text('program_id').references(() => workoutPrograms.id, { onDelete: 'set null' }),
    name: text('name').notNull(),
    dayLabel: text('day_label'),
    notes: text('notes'),
    sortOrder: integer('sort_order').notNull().default(0),
    ...syncColumns(),
  },
  (t) => [
    index('workout_templates_program_idx').on(t.programId, t.sortOrder),
    check('workout_templates_name_len', sql`length(trim(${t.name})) BETWEEN 1 AND 100`),
  ],
);

/**
 * An exercise slot in a routine. Exercises sharing a superset_group_id (and adjacent by
 * position) form a superset (2), tri-set (3) or giant set (4+).
 */
export const workoutTemplateExercises = sqliteTable(
  'workout_template_exercises',
  {
    id: id(),
    templateId: text('template_id')
      .notNull()
      .references(() => workoutTemplates.id, { onDelete: 'cascade' }),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'restrict' }),
    position: integer('position').notNull(),
    supersetGroupId: text('superset_group_id'),
    restSeconds: integer('rest_seconds'),
    instructions: text('instructions'),
    ...syncColumns(),
  },
  (t) => [
    index('workout_template_exercises_template_idx').on(t.templateId, t.position),
    index('workout_template_exercises_exercise_idx').on(t.exerciseId),
    check('wte_position', sql`${t.position} >= 0`),
    check('wte_rest', sql`${t.restSeconds} IS NULL OR ${t.restSeconds} BETWEEN 0 AND 3600`),
  ],
);

/** Per-set targets for a routine slot (supports pyramids / different targets per set). */
export const workoutTemplateSets = sqliteTable(
  'workout_template_sets',
  {
    id: id(),
    templateExerciseId: text('template_exercise_id')
      .notNull()
      .references(() => workoutTemplateExercises.id, { onDelete: 'cascade' }),
    position: integer('position').notNull(),
    setType: text('set_type').$type<SetType>().notNull().default('working'),
    targetRepsMin: integer('target_reps_min'),
    targetRepsMax: integer('target_reps_max'),
    targetWeightKg: real('target_weight_kg'),
    targetDurationSeconds: integer('target_duration_seconds'),
    targetRir: integer('target_rir'),
    targetRpe: real('target_rpe'),
    ...syncColumns(),
  },
  (t) => [
    index('workout_template_sets_parent_idx').on(t.templateExerciseId, t.position),
    check('wts_set_type', inList(t.setType, SET_TYPES)),
    check('wts_position', sql`${t.position} >= 0`),
    check(
      'wts_reps',
      sql`(${t.targetRepsMin} IS NULL OR ${t.targetRepsMin} BETWEEN 0 AND 1000) AND (${t.targetRepsMax} IS NULL OR ${t.targetRepsMax} BETWEEN 0 AND 1000) AND (${t.targetRepsMin} IS NULL OR ${t.targetRepsMax} IS NULL OR ${t.targetRepsMin} <= ${t.targetRepsMax})`,
    ),
    check('wts_weight', sql`${t.targetWeightKg} IS NULL OR ${t.targetWeightKg} BETWEEN 0 AND 2000`),
    check(
      'wts_duration',
      sql`${t.targetDurationSeconds} IS NULL OR ${t.targetDurationSeconds} BETWEEN 0 AND 86400`,
    ),
    check('wts_rir', sql`${t.targetRir} IS NULL OR ${t.targetRir} BETWEEN 0 AND 10`),
    check(
      'wts_rpe',
      sql`${t.targetRpe} IS NULL OR (${t.targetRpe} BETWEEN 1 AND 10 AND ${t.targetRpe} * 2 = CAST(${t.targetRpe} * 2 AS INTEGER))`,
    ),
  ],
);
