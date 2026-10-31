/**
 * Export → restore round trip, atomic and validated restore, CSV exports.
 */
import { emptyTemplateSet } from '@/core/domain/routine';
import { BACKUP_FORMAT, parseBackup, type Backup } from '@/data/repositories/dataRepository';
import { BODY_WEIGHT_TYPE_ID } from '@/db/seed/builtins';
import { builtinIds } from '@/lib/deterministicIds';
import { ValidationError } from '@/lib/errors';
import { logWorkout } from '../helpers/logWorkout';
import { createTestRepos } from '../helpers/testRepos';

const BENCH = builtinIds.exercise('barbell-bench-press');
const SQUAT = builtinIds.exercise('barbell-back-squat');

type T = Awaited<ReturnType<typeof createTestRepos>>;

async function richDevice() {
  const t = await createTestRepos();
  const landmine = await t.repos.exercises.create({
    name: 'Landmine Press, "angled"',
    primaryMuscle: 'shoulders',
    secondaryMuscles: ['triceps'],
    equipment: 'barbell',
    category: 'compound',
    movementPattern: 'vertical_push',
    loadType: 'weight_reps',
    instructions: ['Hold the end of the bar'],
    isUnilateral: true,
  });
  await t.repos.exercises.setFavorite(BENCH, true);
  const program = await t.repos.routines.createProgram({ name: 'PPL', splitType: 'ppl' });
  await t.repos.routines.saveTemplate({
    name: 'Push A',
    programId: program,
    dayLabel: 'Mon',
    notes: null,
    exercises: [
      {
        exerciseId: BENCH,
        supersetGroupId: null,
        restSeconds: 150,
        instructions: null,
        sets: [{ ...emptyTemplateSet(), targetRepsMin: 6, targetRepsMax: 8, targetWeightKg: 80 }],
      },
    ],
  });
  await t.repos.profile.update({ unitSystem: 'lb', e1rmFormula: 'brzycki' });
  await t.repos.body.addEntry(BODY_WEIGHT_TYPE_ID, 82.5, t.now(), 'morning');
  await logWorkout(
    t,
    [
      {
        exerciseId: BENCH,
        sets: [
          { weightKg: 60, reps: 10, warmup: true },
          { weightKg: 100, reps: 5 },
        ],
      },
      { exerciseId: landmine, sets: [{ weightKg: 40, reps: 10 }] },
    ],
    { name: 'Push, heavy' },
  );
  await logWorkout(t, [{ exerciseId: BENCH, sets: [{ weightKg: 102.5, reps: 5 }] }], {
    name: 'Push 2',
  });
  await logWorkout(t, [{ exerciseId: SQUAT, sets: [{ weightKg: 140, reps: 3 }] }], {
    name: 'Deleted legs',
  });
  const deleted = (await t.repos.history.list()).find((h) => h.name === 'Deleted legs')!;
  await t.repos.history.deleteWorkout(deleted.id);
  return t;
}

const snapshot = async (t: T) => ({
  history: (await t.repos.history.list()).map((h) => ({
    name: h.name,
    startedAt: h.startedAt,
    volume: h.totalVolumeKg,
    exercises: h.exerciseNames,
    records: h.recordCount,
  })),
  records: (await t.repos.records.recent(100)).map((r) => [r.exerciseName, r.recordType, r.value]),
  badges: (await t.repos.records.badges()).map((b) => b.key).sort(),
  custom: (await t.repos.exercises.list({ customOnly: true })).map((e) => [e.name, e.isFavorite]),
  favorites: (await t.repos.exercises.list({ favoritesOnly: true })).map((e) => e.id),
  programs: (await t.repos.routines.listPrograms()).map((p) => p.name),
  templates: (await t.repos.routines.listTemplates()).map((x) => [x.name, x.exerciseCount]),
  profile: await t.repos.profile.get().then((p) => [p.unitSystem, p.e1rmFormula]),
  body: (await t.repos.body.entries(BODY_WEIGHT_TYPE_ID)).map((e) => [e.value, e.note]),
});

describe('JSON backup and restore', () => {
  it('restores an exact copy on another device, replacing what was there', async () => {
    const a = await richDevice();
    const file = JSON.stringify(await a.repos.data.exportBackup());

    const b = await createTestRepos();
    await logWorkout(b, [{ exerciseId: SQUAT, sets: [{ weightKg: 60, reps: 5 }] }], {
      name: 'Replaced',
    });
    const backup = parseBackup(file);
    expect(b.repos.data.summarise(backup)).toEqual({
      workouts: 2,
      sets: 4,
      routines: 1,
      customExercises: 1,
      measurements: 1,
    });
    await b.repos.data.restoreBackup(backup);

    expect(await snapshot(b)).toEqual(await snapshot(a));
    expect((await snapshot(b)).history.map((h) => h.name)).toEqual(['Push 2', 'Push, heavy']);
    // Restored rows are marked for upload (a signed-in device backs them up).
    const clean = b.sqlite
      .prepare('select count(*) n from workout_sets where _dirty = 0')
      .get() as { n: number };
    expect(clean.n).toBe(0);
    // The deleted workout stays deleted (its deletion marker came along).
    const tomb = b.sqlite
      .prepare(
        "select count(*) n from workout_sessions where name = 'Deleted legs' and deleted_at is not null",
      )
      .get() as { n: number };
    expect(tomb.n).toBe(1);
  });

  it('a damaged backup changes nothing', async () => {
    const a = await richDevice();
    const good = await a.repos.data.exportBackup();
    const b = await createTestRepos();
    await logWorkout(b, [{ exerciseId: SQUAT, sets: [{ weightKg: 60, reps: 5 }] }], {
      name: 'Keep me',
    });
    const before = await snapshot(b);

    const orphan: Backup = structuredClone(good);
    orphan.tables.workout_session_exercises = []; // sets now point at nothing
    await expect(b.repos.data.restoreBackup(orphan)).rejects.toThrow(ValidationError);
    expect(await snapshot(b)).toEqual(before);

    const invalid: Backup = structuredClone(good);
    invalid.tables.workout_sets![0]!.weight_kg = 5000;
    await expect(b.repos.data.restoreBackup(invalid)).rejects.toThrow(/damaged or incomplete/);
    expect(await snapshot(b)).toEqual(before);

    const badTime: Backup = structuredClone(good);
    badTime.tables.workout_sessions![0]!.started_at = 'yesterday-ish';
    await expect(b.repos.data.restoreBackup(badTime)).rejects.toThrow(/damaged or incomplete/);
    expect(await snapshot(b)).toEqual(before);
  });

  it('cannot overwrite built-in exercises', async () => {
    const a = await richDevice();
    const backup = await a.repos.data.exportBackup();
    backup.tables.exercises![0]!.id = BENCH;
    backup.tables.exercises![0]!.name = 'Hijacked';
    const b = await createTestRepos();
    await expect(b.repos.data.restoreBackup(backup)).rejects.toThrow(ValidationError);
    expect((await b.repos.exercises.get(BENCH))?.name).toBe('Barbell Bench Press');
  });

  it('rejects files that are not backups, or from a newer app version', () => {
    expect(() => parseBackup('not json')).toThrow('not valid JSON');
    expect(() => parseBackup('{"hello":1}')).toThrow('not a NyaStrength backup');
    expect(() =>
      parseBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: 'x', tables: 3 }),
      ),
    ).toThrow('damaged or incomplete');
    expect(() =>
      parseBackup(
        JSON.stringify({ format: BACKUP_FORMAT, version: 99, exportedAt: 'x', tables: {} }),
      ),
    ).toThrow('newer version');
    // A byte-order mark (some editors add one) is fine.
    expect(
      parseBackup(
        `﻿${JSON.stringify({ format: BACKUP_FORMAT, version: 1, exportedAt: 'x', tables: {} })}`,
      ).version,
    ).toBe(1);
  });
});

describe('CSV export', () => {
  it('lists every completed set of finished workouts in the chosen unit', async () => {
    const a = await richDevice();
    const csv = await a.repos.data.workoutsCsv('lb');
    const lines = csv.replace(/^﻿/, '').trimEnd().split('\r\n');
    expect(lines[0]).toBe(
      'Date,Time,Workout,Workout duration (min),Exercise,Set,Set type,Weight (lb),Reps,Duration (s),RIR,RPE',
    );
    // 2 workouts: warm-up + work set + landmine, then one set. The deleted workout is absent.
    expect(lines).toHaveLength(5);
    expect(lines[1]).toMatch(
      /^\d{4}-\d{2}-\d{2},\d{2}:\d{2},"Push, heavy",60,Barbell Bench Press,1,warmup,132.28,10,,,$/,
    );
    expect(lines[2]).toMatch(/,Barbell Bench Press,2,working,220.46,5,,,$/);
    expect(lines[3]).toMatch(/,"Landmine Press, ""angled""",1,working,88.18,10,,,$/);
    expect(csv).not.toContain('Deleted legs');
    const kg = await a.repos.data.workoutsCsv('kg');
    expect(kg).toContain(',Barbell Bench Press,1,working,102.5,5,,,');
  });

  it('lists body measurements with their units', async () => {
    const a = await richDevice();
    const csv = await a.repos.data.measurementsCsv('lb');
    const lines = csv.replace(/^﻿/, '').trimEnd().split('\r\n');
    expect(lines[0]).toBe('Date,Time,Measurement,Value,Unit,Note');
    expect(lines[1]).toMatch(/,Body Weight,181.88,lb,morning$/);
  });
});
