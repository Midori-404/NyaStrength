import { sql } from 'drizzle-orm';
import { check, integer, real, text, sqliteTable } from 'drizzle-orm/sqlite-core';

import {
  E1RM_FORMULAS,
  UNIT_SYSTEMS,
  type E1rmFormula,
  type UnitSystem,
} from '@/core/domain/enums';
import type { EquipmentSettings, TrainingPreferences } from '@/core/domain/settings';
import { id, syncColumns } from './columns';
import { inList } from './sqlUtil';

/** Single-row table: the owner's profile and synced preferences. id = 'me' locally. */
export const profile = sqliteTable(
  'profile',
  {
    id: id(),
    displayName: text('display_name'),
    unitSystem: text('unit_system').$type<UnitSystem>().notNull().default('kg'),
    heightCm: real('height_cm'),
    birthYear: integer('birth_year'),
    defaultRestSeconds: integer('default_rest_seconds').notNull().default(120),
    e1rmFormula: text('e1rm_formula').$type<E1rmFormula>().notNull().default('epley'),
    suggestionsEnabled: integer('suggestions_enabled', { mode: 'boolean' }).notNull().default(true),
    weekStartsOn: integer('week_starts_on').notNull().default(1),
    equipment: text('equipment', { mode: 'json' }).$type<EquipmentSettings>().notNull(),
    trainingPrefs: text('training_prefs', { mode: 'json' }).$type<TrainingPreferences>().notNull(),
    ...syncColumns(),
  },
  (t) => [
    check('profile_unit_system', inList(t.unitSystem, UNIT_SYSTEMS)),
    check('profile_e1rm_formula', inList(t.e1rmFormula, E1RM_FORMULAS)),
    check('profile_height', sql`${t.heightCm} IS NULL OR (${t.heightCm} BETWEEN 50 AND 300)`),
    check('profile_rest', sql`${t.defaultRestSeconds} BETWEEN 0 AND 3600`),
    check('profile_week_start', sql`${t.weekStartsOn} IN (0, 1, 6)`),
  ],
);
