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

import {
  EQUIPMENT,
  EXERCISE_CATEGORIES,
  LOAD_TYPES,
  MOVEMENT_PATTERNS,
  MUSCLE_GROUPS,
  type Equipment,
  type ExerciseCategory,
  type LoadType,
  type MovementPattern,
  type MuscleGroup,
} from '@/core/domain/enums';
import { id, syncColumns } from './columns';
import { inList } from './sqlUtil';

/**
 * Built-in and custom exercises live in ONE table (is_builtin flag) so every foreign key
 * from routines and history points at a single table. Built-in rows have deterministic
 * UUIDv5 ids derived from their slug, identical on every device and on the server.
 */
export const exercises = sqliteTable(
  'exercises',
  {
    id: id(),
    isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
    slug: text('slug').notNull(),
    name: text('name').notNull(),
    primaryMuscle: text('primary_muscle').$type<MuscleGroup>().notNull(),
    secondaryMuscles: text('secondary_muscles', { mode: 'json' })
      .$type<MuscleGroup[]>()
      .notNull()
      .default(sql`'[]'`),
    equipment: text('equipment').$type<Equipment>().notNull(),
    category: text('category').$type<ExerciseCategory>().notNull(),
    movementPattern: text('movement_pattern').$type<MovementPattern>().notNull(),
    loadType: text('load_type').$type<LoadType>().notNull().default('weight_reps'),
    instructions: text('instructions', { mode: 'json' })
      .$type<string[]>()
      .notNull()
      .default(sql`'[]'`),
    imageKey: text('image_key'),
    isUnilateral: integer('is_unilateral', { mode: 'boolean' }).notNull().default(false),
    /** Optional per-exercise stepper increment (kg). Null = derive from equipment. */
    incrementKg: real('increment_kg'),
    archivedAt: integer('archived_at'),
    ...syncColumns(),
  },
  (t) => [
    uniqueIndex('exercises_slug_unique').on(t.slug),
    index('exercises_name_idx').on(t.name),
    index('exercises_primary_muscle_idx').on(t.primaryMuscle),
    index('exercises_equipment_idx').on(t.equipment),
    check('exercises_primary_muscle', inList(t.primaryMuscle, MUSCLE_GROUPS)),
    check('exercises_equipment', inList(t.equipment, EQUIPMENT)),
    check('exercises_category', inList(t.category, EXERCISE_CATEGORIES)),
    check('exercises_movement_pattern', inList(t.movementPattern, MOVEMENT_PATTERNS)),
    check('exercises_load_type', inList(t.loadType, LOAD_TYPES)),
    check('exercises_name_len', sql`length(trim(${t.name})) BETWEEN 1 AND 100`),
    check('exercises_increment', sql`${t.incrementKg} IS NULL OR ${t.incrementKg} > 0`),
  ],
);

/** Favourite marker. id = UUIDv5(exercise_id) so two devices favouriting converge. */
export const exerciseFavorites = sqliteTable(
  'exercise_favorites',
  {
    id: id(),
    exerciseId: text('exercise_id')
      .notNull()
      .references(() => exercises.id, { onDelete: 'cascade' }),
    ...syncColumns(),
  },
  (t) => [uniqueIndex('exercise_favorites_exercise_unique').on(t.exerciseId)],
);
