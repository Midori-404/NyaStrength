import { readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { count, eq } from 'drizzle-orm';

import { parseEquipmentSettings, parseTrainingPreferences } from '@/core/domain/settings';
import { toKg } from '@/core/units/units';
import { createGate } from '@/db/gate';
import { appliedMigrationCount, runMigrations, type MigrationBundle } from '@/db/migrate';
import {
  appKv,
  bodyMetricTypes,
  exercises,
  profile,
  workoutNotes,
  workoutPrograms,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplates,
} from '@/db/schema';
import { BUILTIN_METRIC_TYPES, PROFILE_ID, SEED_VERSION } from '@/db/seed/builtins';
import { SEED_VERSION_KEY, getBuiltinExercises, seedDatabase } from '@/db/seed/seed';
import { createDrizzle } from '@/db/transport';
import type { Queryable } from '@/db/types';
import { builtinIds } from '@/lib/deterministicIds';
import { rootCause } from '@/lib/errors';
import {
  TEST_NOW,
  bundle,
  createBetterSqliteTransport,
  createRawTestDb,
  createTestDb,
} from '../helpers/testDb';

const EXPECTED_TABLES = [
  '__drizzle_migrations',
  'app_kv',
  'body_metric_types',
  'body_metrics',
  'exercise_favorites',
  'exercises',
  'personal_records',
  'profile',
  'reminders',
  'sync_metadata',
  'user_achievements',
  'workout_notes',
  'workout_programs',
  'workout_session_exercises',
  'workout_sessions',
  'workout_sets',
  'workout_template_exercises',
  'workout_template_sets',
  'workout_templates',
].sort();

const stamp = { createdAt: TEST_NOW, updatedAt: TEST_NOW };

/** Asserts a query fails with a SQLite error matching `pattern` (unwrapping drizzle). */
async function expectDbError(promise: Promise<unknown>, pattern: RegExp | string) {
  const error = await promise.then(
    () => {
      throw new Error('expected the query to fail');
    },
    (e: unknown) => e,
  );
  expect(String((rootCause(error) as Error).message)).toMatch(pattern);
}
const BENCH_ID = builtinIds.exercise('barbell-bench-press');

async function exerciseCount(db: Queryable) {
  return (await db.select({ n: count() }).from(exercises).get())!.n;
}

async function insertSessionTree(db: Queryable) {
  await db
    .insert(workoutSessions)
    .values({ id: 's1', name: 'Push A', startedAt: TEST_NOW, ...stamp })
    .run();
  await db
    .insert(workoutSessionExercises)
    .values({ id: 'se1', sessionId: 's1', exerciseId: BENCH_ID, position: 0, ...stamp })
    .run();
  await db
    .insert(workoutSets)
    .values({ id: 'set1', sessionExerciseId: 'se1', position: 0, weightKg: 80, reps: 8, ...stamp })
    .run();
  await db
    .insert(workoutNotes)
    .values({ id: 'n1', sessionId: 's1', sessionExerciseId: 'se1', body: 'Felt strong', ...stamp })
    .run();
}

describe('migrations', () => {
  it('bundle matches the migration files and journal on disk', () => {
    const dir = join(__dirname, '../../src/db/migrations');
    const sqlFiles = readdirSync(dir).filter((f) => f.endsWith('.sql'));
    const journal = JSON.parse(readFileSync(join(dir, 'meta/_journal.json'), 'utf8')) as {
      entries: { tag: string }[];
    };
    expect(journal.entries.map((e) => `${e.tag}.sql`).sort()).toEqual(sqlFiles.sort());
    expect(Object.keys(bundle.migrations)).toHaveLength(sqlFiles.length);
  });

  it('creates every table', async () => {
    const { sqlite } = await createTestDb();
    const tables = sqlite
      .prepare("SELECT name FROM sqlite_master WHERE type='table' AND name NOT LIKE 'sqlite_%'")
      .all()
      .map((r) => (r as { name: string }).name)
      .sort();
    expect(tables).toEqual(EXPECTED_TABLES);
  });

  it('is idempotent: re-running applies nothing', async () => {
    const { db, gate } = await createTestDb();
    const before = await appliedMigrationCount(db);
    expect(await runMigrations(gate, bundle)).toEqual([]);
    expect(await appliedMigrationCount(db)).toBe(before);
    expect(before).toBe(bundle.journal.entries.length);
  });

  it('enables foreign keys on the connection', async () => {
    const { sqlite } = await createTestDb();
    expect(sqlite.pragma('foreign_keys', { simple: true })).toBe(1);
  });

  it('rolls back every statement of a failing migration batch', async () => {
    const { sqlite, gate } = createRawTestDb();
    const broken: MigrationBundle = {
      journal: {
        entries: [
          ...bundle.journal.entries,
          { idx: 99, when: Date.UTC(2099, 0, 1), tag: '9999_broken', breakpoints: true },
        ],
      },
      migrations: {
        ...bundle.migrations,
        m0099: 'CREATE TABLE ok_table (id integer);--> statement-breakpoint\nTHIS IS NOT SQL;',
      },
    };
    await expect(runMigrations(gate, broken)).rejects.toThrow();
    const tables = sqlite
      .prepare(
        "SELECT name FROM sqlite_master WHERE type='table' AND name IN ('ok_table','exercises')",
      )
      .all();
    expect(tables).toHaveLength(0);
  });
});

describe('seeding', () => {
  it('seeds every built-in exercise with deterministic ids and no dirty flag', async () => {
    const { db } = await createTestDb();
    const seed = getBuiltinExercises();
    expect(seed.length).toBeGreaterThan(500);
    const rows = await db.select().from(exercises).all();
    expect(rows).toHaveLength(seed.length);
    for (const row of rows) {
      expect(row.isBuiltin).toBe(true);
      expect(row.dirty).toBe(false);
      expect(row.id).toBe(builtinIds.exercise(row.slug));
      expect(Array.isArray(row.secondaryMuscles)).toBe(true);
      expect(Array.isArray(row.instructions)).toBe(true);
    }
  });

  it('contains the core lifts under searchable names', async () => {
    const { db } = await createTestDb();
    for (const name of [
      'Barbell Bench Press',
      'Barbell Back Squat',
      'Barbell Deadlift',
      'Overhead Press (Barbell)',
      'Barbell Row',
      'Pull-Up',
      'Romanian Deadlift',
      'Dumbbell Lateral Raise',
      'Triceps Pushdown',
      'Leg Press',
    ]) {
      const row = await db.select().from(exercises).where(eq(exercises.name, name)).get();
      expect(row).toBeDefined();
    }
  });

  it('covers every muscle group and every equipment type', async () => {
    const { db } = await createTestDb();
    const muscles = (await db.selectDistinct({ m: exercises.primaryMuscle }).from(exercises).all())
      .map((r) => r.m)
      .sort();
    expect(muscles).toEqual(
      [
        'abdominals',
        'back',
        'biceps',
        'calves',
        'chest',
        'forearms',
        'glutes',
        'hamstrings',
        'lower_back',
        'obliques',
        'quadriceps',
        'shoulders',
        'triceps',
      ].sort(),
    );
    const equipment = await db.selectDistinct({ e: exercises.equipment }).from(exercises).all();
    expect(equipment).toHaveLength(9);
  });

  it('seeds built-in metric types and a valid default profile', async () => {
    const { db } = await createTestDb();
    expect(await db.select().from(bodyMetricTypes).all()).toHaveLength(BUILTIN_METRIC_TYPES.length);
    const me = await db.select().from(profile).where(eq(profile.id, PROFILE_ID)).get();
    expect(me).toBeDefined();
    expect(me!.unitSystem).toBe('kg');
    expect(me!.defaultRestSeconds).toBe(120);
    expect(parseEquipmentSettings(me!.equipment).plates.kg.barWeight).toBe(20);
    expect(parseTrainingPreferences(me!.trainingPrefs).autoStartRestTimer).toBe(true);
    expect(me!.dirty).toBe(true);
  });

  it('records the seed version and skips work on the next launch', async () => {
    const { db, gate } = await createTestDb();
    const kv = await db.select().from(appKv).where(eq(appKv.key, SEED_VERSION_KEY)).get();
    expect(kv?.value).toBe(SEED_VERSION);
    expect(await seedDatabase(gate, TEST_NOW + 1000)).toBe(false);
  });

  it('re-seeding updates built-ins without duplicating them or touching user data', async () => {
    const { db, gate } = await createTestDb();
    await db
      .insert(exercises)
      .values({
        id: 'custom-1',
        slug: 'custom-custom-1',
        name: 'My Landmine Press',
        primaryMuscle: 'shoulders',
        equipment: 'barbell',
        category: 'compound',
        movementPattern: 'vertical_push',
        ...stamp,
      })
      .run();
    await db.update(profile).set({ unitSystem: 'lb' }).where(eq(profile.id, PROFILE_ID)).run();
    // Corrupt a built-in to verify the re-seed repairs it.
    await db.update(exercises).set({ name: 'Broken' }).where(eq(exercises.id, BENCH_ID)).run();
    await db.delete(appKv).where(eq(appKv.key, SEED_VERSION_KEY)).run();

    expect(await seedDatabase(gate, TEST_NOW + 5000)).toBe(true);

    expect(await exerciseCount(db)).toBe(getBuiltinExercises().length + 1);
    const bench = await db.select().from(exercises).where(eq(exercises.id, BENCH_ID)).get();
    expect(bench!.name).toBe('Barbell Bench Press');
    const custom = await db.select().from(exercises).where(eq(exercises.id, 'custom-1')).get();
    expect(custom!.name).toBe('My Landmine Press');
    expect((await db.select().from(profile).get())!.unitSystem).toBe('lb');
  });

  it('does not record the seed version when seeding fails part-way', async () => {
    const { sqlite, db, gate } = createRawTestDb();
    await runMigrations(gate, bundle);
    // A transport that fails on the 3rd exercise insert batch, like a full disk would.
    const real = createBetterSqliteTransport(sqlite);
    let inserts = 0;
    const failingGate = createGate(
      createDrizzle(async (text, params, method) => {
        if (text.startsWith('insert into "exercises"') && ++inserts === 3) {
          throw new Error('disk full');
        }
        return real(text, params, method);
      }),
    );
    await expectDbError(seedDatabase(failingGate, TEST_NOW), 'disk full');
    expect(inserts).toBe(3);
    expect(await exerciseCount(db)).toBe(0);
    expect(await db.select().from(appKv).all()).toHaveLength(0);
    // The next launch succeeds.
    expect(await seedDatabase(gate, TEST_NOW)).toBe(true);
    expect(await exerciseCount(db)).toBe(getBuiltinExercises().length);
  });
});

describe('relational integrity', () => {
  it('rejects orphan rows', async () => {
    const { db } = await createTestDb();
    await expectDbError(
      db
        .insert(workoutSets)
        .values({ id: 'x', sessionExerciseId: 'missing', position: 0, ...stamp })
        .run(),
      /FOREIGN KEY/,
    );
  });

  it('cascades a session delete to its exercises, sets and notes', async () => {
    const { db } = await createTestDb();
    await insertSessionTree(db);
    await db.delete(workoutSessions).where(eq(workoutSessions.id, 's1')).run();
    expect(await db.select().from(workoutSessionExercises).all()).toHaveLength(0);
    expect(await db.select().from(workoutSets).all()).toHaveLength(0);
    expect(await db.select().from(workoutNotes).all()).toHaveLength(0);
  });

  it('refuses to hard-delete an exercise that history references', async () => {
    const { db } = await createTestDb();
    await insertSessionTree(db);
    await expectDbError(
      db.delete(exercises).where(eq(exercises.id, BENCH_ID)).run(),
      /FOREIGN KEY/,
    );
  });

  it('detaches routines when their program is deleted', async () => {
    const { db } = await createTestDb();
    await db
      .insert(workoutPrograms)
      .values({ id: 'p1', name: 'PPL', splitType: 'ppl', ...stamp })
      .run();
    await db
      .insert(workoutTemplates)
      .values({ id: 't1', programId: 'p1', name: 'Push', ...stamp })
      .run();
    await db.delete(workoutPrograms).where(eq(workoutPrograms.id, 'p1')).run();
    expect((await db.select().from(workoutTemplates).get())!.programId).toBeNull();
  });
});

describe('check constraints', () => {
  async function insertSet(values: Partial<typeof workoutSets.$inferInsert>) {
    const { db } = await createTestDb();
    await insertSessionTree(db);
    return db
      .insert(workoutSets)
      .values({ id: 'set2', sessionExerciseId: 'se1', position: 1, ...stamp, ...values })
      .run();
  }

  it.each([
    ['negative reps', { reps: -1 }],
    ['too many reps', { reps: 1001 }],
    ['weight above limit', { weightKg: 2000.5 }],
    ['negative weight', { weightKg: -5 }],
    ['RIR above 10', { rir: 11 }],
    ['RPE not in 0.5 steps', { rpe: 7.3 }],
    ['RPE below 1', { rpe: 0.5 }],
    ['completed without timestamp', { isCompleted: true }],
    ['unknown set type', { setType: 'mega' as never }],
  ])('rejects %s', async (_label, values) => {
    await expectDbError(insertSet(values), /CHECK/);
  });

  it.each([
    ['RPE 7.5', { rpe: 7.5 }],
    ['RPE 10', { rpe: 10 }],
    ['zero reps', { reps: 0 }],
    ['completed with timestamp', { isCompleted: true, completedAt: TEST_NOW }],
    ['warm-up set', { setType: 'warmup' as const }],
  ])('accepts %s', async (_label, values) => {
    await expect(insertSet(values)).resolves.toBeDefined();
  });

  it('requires an end time for completed sessions and a pause time for paused ones', async () => {
    const { db } = await createTestDb();
    const session = (values: Partial<typeof workoutSessions.$inferInsert>) =>
      db
        .insert(workoutSessions)
        .values({ id: 'x', name: 'X', startedAt: TEST_NOW, ...stamp, ...values })
        .run();
    await expectDbError(session({ status: 'completed' }), /CHECK/);
    await expectDbError(session({ status: 'paused' }), /CHECK/);
    await expectDbError(session({ status: 'completed', endedAt: TEST_NOW - 1 }), /CHECK/);
  });

  it('rejects unknown enum values and blank names', async () => {
    const { db } = await createTestDb();
    await expectDbError(
      db
        .insert(exercises)
        .values({
          id: 'bad',
          slug: 'bad',
          name: 'Bad',
          primaryMuscle: 'neck' as never,
          equipment: 'barbell',
          category: 'compound',
          movementPattern: 'hinge',
          ...stamp,
        })
        .run(),
      /CHECK/,
    );
    await expectDbError(
      db
        .insert(workoutPrograms)
        .values({ id: 'p', name: '   ', ...stamp })
        .run(),
      /CHECK/,
    );
  });
});

describe('numeric precision', () => {
  it('stores pound-converted weights without loss', async () => {
    const { db } = await createTestDb();
    await insertSessionTree(db);
    const kg = toKg(225, 'lb');
    await db.update(workoutSets).set({ weightKg: kg }).where(eq(workoutSets.id, 'set1')).run();
    expect((await db.select().from(workoutSets).get())!.weightKg).toBe(kg);
  });
});

describe('fresh database', () => {
  it('can be created from nothing by the same path the app uses', async () => {
    const { db, gate } = createRawTestDb();
    expect(await runMigrations(gate, bundle)).toEqual(bundle.journal.entries.map((e) => e.tag));
    expect(await exerciseCount(db)).toBe(0);
    expect(await seedDatabase(gate, TEST_NOW)).toBe(true);
    expect(await exerciseCount(db)).toBe(getBuiltinExercises().length);
  });
});
