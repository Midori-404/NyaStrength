import { toKg } from '@/core/units/units';
import { emptyTemplateSet } from '@/core/domain/routine';
import { createRepositories } from '@/data/repositories';
import { ChangeBus } from '@/data/events';
import { ActiveSessionError } from '@/data/repositories/shared';
import { builtinIds } from '@/lib/deterministicIds';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { createTestRepos } from '../helpers/testRepos';

const BENCH = builtinIds.exercise('barbell-bench-press');
const SQUAT = builtinIds.exercise('barbell-back-squat');
const PULLUP = builtinIds.exercise('pull-up');
const PLANK = builtinIds.exercise('plank');

async function startWith(t: Awaited<ReturnType<typeof createTestRepos>>, ...exerciseIds: string[]) {
  const id = await t.repos.sessions.start({ name: 'Test' });
  await t.repos.sessions.addExercises(id, exerciseIds);
  return id;
}

const view = async (t: Awaited<ReturnType<typeof createTestRepos>>, id: string) =>
  (await t.repos.sessions.get(id))!;

describe('workout creation', () => {
  it('starts an empty workout with a time-based name', async () => {
    const t = await createTestRepos(new Date(2026, 9, 31, 18, 30).getTime());
    const id = await t.repos.sessions.start();
    const s = await view(t, id);
    expect(s).toMatchObject({ name: 'Evening Workout', status: 'active', exercises: [] });
    expect((await t.repos.sessions.getActive())?.id).toBe(id);
  });

  it('starts from a routine, copying exercises, targets, rest and supersets', async () => {
    const t = await createTestRepos();
    const templateId = await t.repos.routines.saveTemplate({
      name: 'Push',
      programId: null,
      dayLabel: null,
      notes: null,
      exercises: [
        {
          exerciseId: BENCH,
          supersetGroupId: 'g',
          restSeconds: 150,
          instructions: null,
          sets: [{ ...emptyTemplateSet(), targetRepsMin: 6, targetRepsMax: 8, targetWeightKg: 80 }],
        },
        {
          exerciseId: PULLUP,
          supersetGroupId: 'g',
          restSeconds: 90,
          instructions: null,
          sets: [emptyTemplateSet(), emptyTemplateSet()],
        },
      ],
    });
    const id = await t.repos.sessions.start({ templateId });
    const s = await view(t, id);
    expect(s.name).toBe('Push');
    expect(s.templateId).toBe(templateId);
    expect(s.exercises.map((e) => e.name)).toEqual(['Barbell Bench Press', 'Pull-Up']);
    expect(s.exercises[0]!.sets[0]).toMatchObject({
      targetRepsMin: 6,
      targetRepsMax: 8,
      targetWeightKg: 80,
      weightKg: null,
      reps: null,
    });
    expect(s.exercises[1]!.sets).toHaveLength(2);
    expect(s.exercises[0]!.supersetGroupId).toBe(s.exercises[1]!.supersetGroupId);
    expect(s.exercises[0]!.supersetGroupId).not.toBe('g'); // re-issued per session
    expect(s.exercises[0]!.restSeconds).toBe(150);
  });

  it('prevents a second workout while one is open (double tap)', async () => {
    const t = await createTestRepos();
    const [a, b] = await Promise.allSettled([t.repos.sessions.start(), t.repos.sessions.start()]);
    expect(a.status).toBe('fulfilled');
    expect(b.status).toBe('rejected');
    expect((b as PromiseRejectedResult).reason).toBeInstanceOf(ActiveSessionError);
    const n = t.sqlite.prepare('select count(*) n from workout_sessions').get() as { n: number };
    expect(n.n).toBe(1);
  });

  it('adds exercises with 3 sets, or as many as last time', async () => {
    const t = await createTestRepos();
    const first = await startWith(t, BENCH);
    const s1 = await view(t, first);
    expect(s1.exercises[0]!.sets).toHaveLength(3);
    for (const set of s1.exercises[0]!.sets.slice(0, 2))
      await t.repos.sessions.completeSet(set.id, { weightKg: 80, reps: 8 });
    await t.repos.sessions.finish(first);
    const second = await startWith(t, BENCH);
    expect((await view(t, second)).exercises[0]!.sets).toHaveLength(2);
  });
});

describe('logging sets', () => {
  it('completes a set with typed values, timestamps it and fills placeholders otherwise', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const [s1, s2] = (await view(t, id)).exercises[0]!.sets;
    await t.repos.sessions.updateSet(s1!.id, { weightKg: 85, reps: 8, rir: 2 });
    t.advance(5_000);
    await t.repos.sessions.completeSet(s1!.id, { weightKg: 80, reps: 10 });
    await t.repos.sessions.completeSet(s2!.id, { weightKg: 80, reps: 10 });
    const sets = (await view(t, id)).exercises[0]!.sets;
    expect(sets[0]).toMatchObject({
      weightKg: 85,
      reps: 8,
      rir: 2,
      isCompleted: true,
      completedAt: t.now(),
    });
    expect(sets[1]).toMatchObject({ weightKg: 80, reps: 10, isCompleted: true });
    expect((await view(t, id)).exercises[0]!.startedAt).toBe(t.now());
  });

  it('is idempotent: completing twice does not change the set or emit again', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const setId = (await view(t, id)).exercises[0]!.sets[0]!.id;
    await t.repos.sessions.completeSet(setId, { weightKg: 100, reps: 5 });
    const firstCompletedAt = (await view(t, id)).exercises[0]!.sets[0]!.completedAt;
    const eventsBefore = t.events.length;
    t.advance(10_000);
    const results = await Promise.all([
      t.repos.sessions.completeSet(setId, { weightKg: 1, reps: 1 }),
      t.repos.sessions.completeSet(setId, { weightKg: 1, reps: 1 }),
    ]);
    expect(results).toEqual([{ alreadyCompleted: true }, { alreadyCompleted: true }]);
    const set = (await view(t, id)).exercises[0]!.sets[0]!;
    expect(set).toMatchObject({ weightKg: 100, reps: 5, completedAt: firstCompletedAt });
    expect(t.events.length).toBe(eventsBefore);
  });

  it('requires the values the exercise type needs', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH, PULLUP, PLANK);
    const [bench, pullup, plank] = (await view(t, id)).exercises;
    await expect(t.repos.sessions.completeSet(bench!.sets[0]!.id)).rejects.toThrow('weight');
    await expect(
      t.repos.sessions.completeSet(bench!.sets[0]!.id, { weightKg: 60 }),
    ).rejects.toThrow('reps');
    await expect(
      t.repos.sessions.completeSet(bench!.sets[0]!.id, { weightKg: 60, reps: 0 }),
    ).rejects.toThrow('reps');
    // bodyweight: reps only
    await expect(t.repos.sessions.completeSet(pullup!.sets[0]!.id, { reps: 8 })).resolves.toEqual({
      alreadyCompleted: false,
    });
    // duration
    await expect(t.repos.sessions.completeSet(plank!.sets[0]!.id)).rejects.toThrow('duration');
    await t.repos.sessions.completeSet(plank!.sets[0]!.id, { durationSeconds: 60 });
  });

  it('edits weight and reps, including on completed sets, with validation', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const setId = (await view(t, id)).exercises[0]!.sets[0]!.id;
    await t.repos.sessions.completeSet(setId, { weightKg: 80, reps: 8 });
    await t.repos.sessions.updateSet(setId, {
      weightKg: 82.5,
      reps: 7,
      rpe: 8.5,
      setType: 'failure',
    });
    expect((await view(t, id)).exercises[0]!.sets[0]).toMatchObject({
      weightKg: 82.5,
      reps: 7,
      rpe: 8.5,
      setType: 'failure',
    });
    await expect(t.repos.sessions.updateSet(setId, { reps: null })).rejects.toThrow(
      'needs its weight and reps',
    );
    await expect(t.repos.sessions.updateSet(setId, { rpe: 8.3 })).rejects.toThrow(ValidationError);
    await expect(t.repos.sessions.updateSet(setId, { weightKg: -1 })).rejects.toThrow(
      ValidationError,
    );
    await expect(t.repos.sessions.updateSet(setId, { reps: 2.5 })).rejects.toThrow(ValidationError);
  });

  it('undoes an accidental completion', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const setId = (await view(t, id)).exercises[0]!.sets[0]!.id;
    await t.repos.sessions.completeSet(setId, { weightKg: 80, reps: 8 });
    await t.repos.sessions.uncompleteSet(setId);
    expect((await view(t, id)).exercises[0]!.sets[0]).toMatchObject({
      isCompleted: false,
      completedAt: null,
      weightKg: 80,
      reps: 8,
    });
    await t.repos.sessions.uncompleteSet(setId); // idempotent
  });

  it('adds and removes sets, keeping positions contiguous', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const ex = (await view(t, id)).exercises[0]!;
    await t.repos.sessions.addSet(ex.id);
    await t.repos.sessions.removeSet(ex.sets[1]!.id);
    const sets = (await view(t, id)).exercises[0]!.sets;
    expect(sets).toHaveLength(3);
    expect(sets.map((s) => s.position)).toEqual([0, 1, 2]);
    expect(sets.map((s) => s.id)).not.toContain(ex.sets[1]!.id);
  });

  it('shows previous performance from the last completed workout only', async () => {
    const t = await createTestRepos();
    const first = await startWith(t, BENCH);
    const sets = (await view(t, first)).exercises[0]!.sets;
    await t.repos.sessions.completeSet(sets[0]!.id, { weightKg: 80, reps: 8 });
    await t.repos.sessions.completeSet(sets[1]!.id, { weightKg: 80, reps: 7 });
    await t.repos.sessions.finish(first);
    t.advance(86_400_000);
    const second = await startWith(t, BENCH, SQUAT);
    const v = await view(t, second);
    expect(v.exercises[0]!.previous).toEqual([
      { weightKg: 80, reps: 8, durationSeconds: null },
      { weightKg: 80, reps: 7, durationSeconds: null },
    ]);
    expect(v.exercises[1]!.previous).toEqual([]);
    // The in-progress workout itself never counts as "previous".
    await t.repos.sessions.completeSet(v.exercises[1]!.sets[0]!.id, { weightKg: 100, reps: 5 });
    expect((await view(t, second)).exercises[1]!.previous).toEqual([]);
  });
});

describe('exercises within a workout', () => {
  it('reorders, skips, supersets and removes', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH, SQUAT, PULLUP);
    let ex = (await view(t, id)).exercises;
    await t.repos.sessions.moveExercise(ex[2]!.id, -1);
    expect((await view(t, id)).exercises.map((e) => e.name)).toEqual([
      'Barbell Bench Press',
      'Pull-Up',
      'Barbell Back Squat',
    ]);
    ex = (await view(t, id)).exercises;
    await t.repos.sessions.linkWithNext(ex[0]!.id);
    ex = (await view(t, id)).exercises;
    expect(ex[0]!.supersetGroupId).not.toBeNull();
    expect(ex[0]!.supersetGroupId).toBe(ex[1]!.supersetGroupId);
    // Moving a member out of the run breaks the superset cleanly.
    await t.repos.sessions.moveExercise(ex[1]!.id, 1);
    ex = (await view(t, id)).exercises;
    expect(ex.every((e) => e.supersetGroupId === null)).toBe(true);
    await t.repos.sessions.setSkipped(ex[2]!.id, true);
    await t.repos.sessions.setRestSeconds(ex[0]!.id, 240);
    await expect(t.repos.sessions.setRestSeconds(ex[0]!.id, -1)).rejects.toThrow(ValidationError);
    await t.repos.sessions.removeExercise(ex[1]!.id);
    ex = (await view(t, id)).exercises;
    expect(ex.map((e) => e.position)).toEqual([0, 1]);
    expect(ex[1]!.skipped).toBe(true);
    expect(ex[0]!.restSeconds).toBe(240);
  });

  it('records notes by category', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const ex = (await view(t, id)).exercises[0]!;
    const n = await t.repos.sessions.addNote(id, ex.id, {
      category: 'injury',
      body: 'Left shoulder twinge',
    });
    await t.repos.sessions.addNote(id, null, { category: 'fatigue', body: 'Slept badly' });
    let v = await view(t, id);
    expect(v.exercises[0]!.notes).toMatchObject([
      { category: 'injury', body: 'Left shoulder twinge' },
    ]);
    expect(v.notes).toMatchObject([{ category: 'fatigue' }]);
    await t.repos.sessions.updateNote(n, { category: 'technique', body: 'Elbows tucked' });
    await t.repos.sessions.deleteNote(v.notes[0]!.id);
    v = await view(t, id);
    expect(v.exercises[0]!.notes[0]).toMatchObject({
      category: 'technique',
      body: 'Elbows tucked',
    });
    expect(v.notes).toEqual([]);
    await expect(
      t.repos.sessions.addNote(id, null, { category: 'general', body: ' ' }),
    ).rejects.toThrow(ValidationError);
  });
});

describe('session lifecycle', () => {
  it('pauses, resumes and excludes paused time from the duration', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    t.advance(10 * 60_000);
    await t.repos.sessions.pause(id);
    t.advance(30 * 60_000);
    await t.repos.sessions.resume(id);
    t.advance(5 * 60_000);
    const set = (await view(t, id)).exercises[0]!.sets[0]!;
    await t.repos.sessions.completeSet(set.id, { weightKg: 60, reps: 10 });
    const summary = await t.repos.sessions.finish(id);
    expect(summary.durationMs).toBe(15 * 60_000);
    expect(summary.totalPausedMs).toBe(30 * 60_000);
  });

  it('logging a set while paused resumes the workout', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    await t.repos.sessions.pause(id);
    t.advance(60_000);
    await t.repos.sessions.completeSet((await view(t, id)).exercises[0]!.sets[0]!.id, {
      weightKg: 60,
      reps: 5,
    });
    expect(await view(t, id)).toMatchObject({
      status: 'active',
      pausedAt: null,
      totalPausedMs: 60_000,
    });
  });

  it('finishing computes totals, discards unfinished sets and keeps skipped exercises', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH, SQUAT, PULLUP);
    const [bench, squat, pullup] = (await view(t, id)).exercises;
    await t.repos.sessions.updateSet(bench!.sets[0]!.id, { setType: 'warmup' });
    await t.repos.sessions.completeSet(bench!.sets[0]!.id, { weightKg: 40, reps: 10 }); // warm-up: excluded
    await t.repos.sessions.completeSet(bench!.sets[1]!.id, { weightKg: 100, reps: 5 });
    await t.repos.sessions.completeSet(bench!.sets[2]!.id, { weightKg: 90, reps: 8 });
    await t.repos.sessions.setSkipped(squat!.id, true);
    await t.repos.sessions.completeSet(pullup!.sets[0]!.id, { reps: 10 }); // bodyweight, no bw recorded → 0 kg
    const summary = await t.repos.sessions.finish(id);
    expect(summary.status).toBe('completed');
    expect(summary.totals).toEqual({ volumeKg: 100 * 5 + 90 * 8, sets: 3, reps: 23 });
    expect(summary).toMatchObject({ totalVolumeKg: 1220, totalSets: 3, totalReps: 23 });
    expect(summary.exercises.map((e) => [e.name, e.sets.length, e.skipped])).toEqual([
      ['Barbell Bench Press', 3, false],
      ['Barbell Back Squat', 0, true],
      ['Pull-Up', 1, false],
    ]);
    expect(await t.repos.sessions.getActive()).toBeNull();
    // A finished workout cannot be finished or edited through the live API again.
    await expect(t.repos.sessions.finish(id)).rejects.toThrow('already finished');
    await expect(t.repos.sessions.completeSet(bench!.sets[1]!.id)).rejects.toThrow(
      'already finished',
    );
  });

  it('refuses to finish an empty workout', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    await expect(t.repos.sessions.finish(id)).rejects.toThrow('cancel');
  });

  it('cancels a workout completely', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    await t.repos.sessions.completeSet((await view(t, id)).exercises[0]!.sets[0]!.id, {
      weightKg: 60,
      reps: 5,
    });
    await t.repos.sessions.cancel(id);
    expect(await t.repos.sessions.get(id)).toBeNull();
    expect(await t.repos.sessions.getActive()).toBeNull();
    const liveSets = t.sqlite
      .prepare('select count(*) n from workout_sets where deleted_at is null')
      .get() as { n: number };
    expect(liveSets.n).toBe(0);
    // a new workout can start afterwards
    await expect(t.repos.sessions.start()).resolves.toEqual(expect.any(String));
  });

  it('lists recent workouts and exercise history', async () => {
    const t = await createTestRepos();
    for (const weight of [60, 70]) {
      const id = await startWith(t, BENCH);
      await t.repos.sessions.completeSet((await view(t, id)).exercises[0]!.sets[0]!.id, {
        weightKg: weight,
        reps: 5,
      });
      t.advance(3_600_000);
      await t.repos.sessions.finish(id);
      t.advance(86_400_000);
    }
    const recent = await t.repos.sessions.recent();
    expect(recent).toHaveLength(2);
    expect(recent[0]).toMatchObject({
      totalVolumeKg: 350,
      exerciseCount: 1,
      durationMs: 3_600_000,
    });
    const history = await t.repos.exercises.history(BENCH);
    expect(history.map((h) => h.sets[0]!.weightKg)).toEqual([70, 60]);
  });
});

describe('offline persistence and crash recovery', () => {
  it('an in-progress workout survives an app restart exactly as it was', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const setId = (await view(t, id)).exercises[0]!.sets[0]!.id;
    await t.repos.sessions.updateSet(setId, { weightKg: 92.5, reps: 6 });
    await t.repos.sessions.completeSet(setId);
    await t.repos.sessions.pause(id);
    const before = await view(t, id);

    // "Restart": brand-new repositories, bus and caches over the same database file.
    const restarted = createRepositories({
      gate: t.gate,
      now: () => t.now(),
      bus: new ChangeBus(),
    });
    const recovered = await restarted.sessions.getActive();
    expect(recovered).toEqual(before);
    expect(recovered!.exercises[0]!.sets[0]).toMatchObject({
      weightKg: 92.5,
      reps: 6,
      isCompleted: true,
    });
  });

  it('every write is durable immediately (no in-memory buffering)', async () => {
    const t = await createTestRepos();
    const id = await startWith(t, BENCH);
    const setId = (await view(t, id)).exercises[0]!.sets[0]!.id;
    await t.repos.sessions.updateSet(setId, { weightKg: 50 });
    const row = t.sqlite
      .prepare('select weight_kg, _dirty from workout_sets where id = ?')
      .get(setId) as {
      weight_kg: number;
      _dirty: number;
    };
    expect(row).toEqual({ weight_kg: 50, _dirty: 1 });
  });
});

describe('per-workout weight unit', () => {
  it('new workouts use the default unit; each workout can switch; weights stay in kg', async () => {
    const t = await createTestRepos();
    const kgWorkout = await t.repos.sessions.start({ name: 'Home gym' });
    expect((await t.repos.sessions.get(kgWorkout))!.unit).toBe('kg');
    await t.repos.sessions.addExercises(kgWorkout, [BENCH]);
    const view = (await t.repos.sessions.get(kgWorkout))!;
    await t.repos.sessions.completeSet(view.exercises[0]!.sets[0]!.id, {
      weightKg: toKg(225, 'lb'),
      reps: 5,
    });

    t.events.length = 0;
    await t.repos.sessions.setUnit(kgWorkout, 'lb');
    expect(t.events).toContainEqual(expect.arrayContaining(['workout_sessions']));
    const switched = (await t.repos.sessions.get(kgWorkout))!;
    expect(switched.unit).toBe('lb');
    // The stored weight is untouched by switching.
    expect(switched.exercises[0]!.sets[0]!.weightKg).toBe(toKg(225, 'lb'));
    // The change is marked for sync.
    const dirty = t.sqlite
      .prepare('select unit, _dirty from workout_sessions where id = ?')
      .get(kgWorkout);
    expect(dirty).toEqual({ unit: 'lb', _dirty: 1 });
  });

  it('can start in a given unit, and the default follows the profile', async () => {
    const t = await createTestRepos();
    await t.repos.profile.update({ unitSystem: 'lb' });
    const a = await t.repos.sessions.start({ name: 'A' });
    expect((await t.repos.sessions.get(a))!.unit).toBe('lb');
    await t.repos.sessions.cancel(a);
    const b = await t.repos.sessions.start({ name: 'B', unit: 'kg' });
    expect((await t.repos.sessions.get(b))!.unit).toBe('kg');
  });

  it('workouts from before units existed show in the profile unit', async () => {
    const t = await createTestRepos();
    const id = await t.repos.sessions.start({ name: 'Old' });
    t.sqlite.prepare('update workout_sessions set unit = null where id = ?').run(id);
    expect((await t.repos.sessions.get(id))!.unit).toBe('kg');
    await t.repos.profile.update({ unitSystem: 'lb' });
    expect((await t.repos.sessions.get(id))!.unit).toBe('lb');
  });

  it('rejects invalid units and unknown workouts', async () => {
    const t = await createTestRepos();
    const id = await t.repos.sessions.start({ name: 'X' });
    await expect(t.repos.sessions.setUnit(id, 'stone' as never)).rejects.toThrow(ValidationError);
    await expect(t.repos.sessions.setUnit('nope', 'lb')).rejects.toThrow(NotFoundError);
  });
});
