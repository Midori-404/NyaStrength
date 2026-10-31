/**
 * Idempotent seeding of built-in reference data and the profile row.
 * Safe to call on every launch: it only does work when SEED_VERSION changes.
 * Runs as ONE transaction; the version marker is written last, so a failed seed is retried
 * on the next launch.
 */
import { eq, sql } from 'drizzle-orm';

import { DEFAULT_EQUIPMENT_SETTINGS, DEFAULT_TRAINING_PREFERENCES } from '@/core/domain/settings';
import type { SeedExercise } from '@/core/domain/seedTypes';
import { builtinIds } from '@/lib/deterministicIds';
import type { DatabaseGate } from '../gate';
import { appKv, bodyMetricTypes, exercises, profile } from '../schema';
import type { Queryable } from '../types';
import { BUILTIN_METRIC_TYPES, PROFILE_ID, SEED_VERSION } from './builtins';
import exerciseSeed from './exercises.json';

export const SEED_VERSION_KEY = 'seed.builtins.version';
const CHUNK = 50;

export function getBuiltinExercises(): SeedExercise[] {
  return exerciseSeed as SeedExercise[];
}

export async function readSeedVersion(db: Queryable): Promise<number | null> {
  const row = await db.select().from(appKv).where(eq(appKv.key, SEED_VERSION_KEY)).get();
  return typeof row?.value === 'number' ? row.value : null;
}

/** Creates the single profile row with defaults if it does not exist. */
export async function ensureProfile(db: Queryable, now: number): Promise<void> {
  await db
    .insert(profile)
    .values({
      id: PROFILE_ID,
      equipment: DEFAULT_EQUIPMENT_SETTINGS,
      trainingPrefs: DEFAULT_TRAINING_PREFERENCES,
      createdAt: now,
      updatedAt: now,
    })
    .onConflictDoNothing({ target: profile.id })
    .run();
}

async function upsertExercises(tx: Queryable, batch: SeedExercise[], now: number) {
  await tx
    .insert(exercises)
    .values(
      batch.map((e) => ({
        id: e.id,
        isBuiltin: true,
        slug: e.slug,
        name: e.name,
        primaryMuscle: e.primaryMuscle,
        secondaryMuscles: e.secondaryMuscles,
        equipment: e.equipment,
        category: e.category,
        movementPattern: e.movementPattern,
        loadType: e.loadType,
        instructions: e.instructions,
        imageKey: e.imageKey,
        isUnilateral: e.isUnilateral,
        createdAt: now,
        updatedAt: now,
        dirty: false, // built-ins exist on the server already; never pushed
      })),
    )
    .onConflictDoUpdate({
      target: exercises.id,
      set: {
        name: sql`excluded.name`,
        slug: sql`excluded.slug`,
        primaryMuscle: sql`excluded.primary_muscle`,
        secondaryMuscles: sql`excluded.secondary_muscles`,
        equipment: sql`excluded.equipment`,
        category: sql`excluded.category`,
        movementPattern: sql`excluded.movement_pattern`,
        loadType: sql`excluded.load_type`,
        instructions: sql`excluded.instructions`,
        imageKey: sql`excluded.image_key`,
        isUnilateral: sql`excluded.is_unilateral`,
        updatedAt: sql`excluded.updated_at`,
      },
      // Never overwrite a user's own exercise.
      setWhere: sql`${exercises.isBuiltin} = 1`,
    })
    .run();
}

/** Returns true if seeding ran, false if already up to date. */
export async function seedDatabase(gate: DatabaseGate, now: number): Promise<boolean> {
  return gate.write(async (tx) => {
    if ((await readSeedVersion(tx)) === SEED_VERSION) {
      await ensureProfile(tx, now);
      return false;
    }

    const seed = getBuiltinExercises();
    for (let i = 0; i < seed.length; i += CHUNK) {
      await upsertExercises(tx, seed.slice(i, i + CHUNK), now);
    }

    await tx
      .insert(bodyMetricTypes)
      .values(
        BUILTIN_METRIC_TYPES.map((t, index) => ({
          id: builtinIds.metricType(t.key),
          isBuiltin: true,
          key: t.key,
          name: t.name,
          kind: t.kind,
          sortOrder: index,
          createdAt: now,
          updatedAt: now,
          dirty: false,
        })),
      )
      .onConflictDoUpdate({
        target: bodyMetricTypes.id,
        set: {
          name: sql`excluded.name`,
          kind: sql`excluded.kind`,
          sortOrder: sql`excluded.sort_order`,
        },
        setWhere: sql`${bodyMetricTypes.isBuiltin} = 1`,
      })
      .run();

    await ensureProfile(tx, now);

    // Written last: the version only records if everything above applied.
    await tx
      .insert(appKv)
      .values({ key: SEED_VERSION_KEY, value: SEED_VERSION, updatedAt: now })
      .onConflictDoUpdate({ target: appKv.key, set: { value: SEED_VERSION, updatedAt: now } })
      .run();
    return true;
  });
}
