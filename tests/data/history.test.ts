import { builtinIds } from '@/lib/deterministicIds';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { logWorkout } from '../helpers/logWorkout';
import { createTestRepos } from '../helpers/testRepos';

const BENCH = builtinIds.exercise('barbell-bench-press');
const SQUAT = builtinIds.exercise('barbell-back-squat');
const PULLUP = builtinIds.exercise('pull-up');
jest.setTimeout(30_000);

const bench = (...pairs: [number, number][]) => ({
  exerciseId: BENCH,
  sets: pairs.map(([weightKg, reps]) => ({ weightKg, reps })),
});

const liveRecords = (t: Awaited<ReturnType<typeof createTestRepos>>) =>
  t.sqlite
    .prepare(
      `select pr.record_type type, pr.value, pr.previous_value prev, s.name session
       from personal_records pr join workout_sessions s on s.id = pr.session_id
       where pr.deleted_at is null order by pr.achieved_at, pr.record_type`,
    )
    .all() as { type: string; value: number; prev: number | null; session: string }[];

describe('personal records persistence', () => {
  it('finishing a workout stores its PRs and shows them in the summary', async () => {
    const t = await createTestRepos();
    const first = await logWorkout(t, [bench([100, 5])], { name: 'W1' });
    expect(first.records).toEqual([]);
    const second = await logWorkout(t, [bench([105, 3])], { name: 'W2' });
    expect(second.records.map((r) => [r.recordType, r.value, r.previousValue])).toEqual([
      ['max_weight', 105, 100],
    ]);
    expect(second.records[0]).toMatchObject({ exerciseName: 'Barbell Bench Press' });
    // 100 kg on the bench also earns the 100 kg club badge.
    expect(first.badges.map((b) => b.key)).toEqual(['first_workout', 'club_bench_100']);
    expect(second.badges.map((b) => b.key)).toEqual(['first_pr']);
    expect(t.events.some((e) => e.includes('personal_records'))).toBe(true);
  });

  it('rebuilding never duplicates rows (deterministic ids)', async () => {
    const t = await createTestRepos();
    await logWorkout(t, [bench([100, 5])]);
    await logWorkout(t, [bench([110, 5])]);
    const before = t.sqlite.prepare('select id from personal_records order by id').all();
    await t.repos.records.rebuildAll();
    await t.repos.records.rebuildAll();
    expect(t.sqlite.prepare('select id from personal_records order by id').all()).toEqual(before);
  });

  it('editing history recalculates totals and records', async () => {
    const t = await createTestRepos();
    await logWorkout(t, [bench([100, 5])], { name: 'W1' });
    const w2 = await logWorkout(t, [bench([105, 5])], { name: 'W2' });
    expect(liveRecords(t).map((r) => r.type)).toContain('max_weight');

    // Correct a typo: W2 was really 95 kg → no longer a PR, totals follow.
    const setId = w2.exercises[0]!.sets[0]!.id;
    await t.repos.history.updateSet(setId, { weightKg: 95 });
    expect(liveRecords(t)).toEqual([]);
    const s = (await t.repos.sessions.get(w2.id))!;
    expect(s.totalVolumeKg).toBe(475);

    // And back up: the record returns (same id revived, no duplicate rows).
    await t.repos.history.updateSet(setId, { weightKg: 105 });
    expect(liveRecords(t).filter((r) => r.type === 'max_weight')).toHaveLength(1);
    expect(
      t.sqlite
        .prepare("select count(*) n from personal_records where record_type = 'max_weight'")
        .get(),
    ).toEqual({ n: 1 });
  });

  it('deleting a workout re-bases later records', async () => {
    const t = await createTestRepos();
    const w1 = await logWorkout(t, [bench([100, 1])], { name: 'W1' });
    await logWorkout(t, [bench([105, 1])], { name: 'W2' });
    await logWorkout(t, [bench([110, 1])], { name: 'W3' });
    expect(
      liveRecords(t)
        .filter((r) => r.type === 'max_weight')
        .map((r) => [r.session, r.prev]),
    ).toEqual([
      ['W2', 100],
      ['W3', 105],
    ]);
    await t.repos.history.deleteWorkout(w1.id);
    // W2 is now the first bench workout (baseline); W3 is still a PR, measured against W2.
    expect(
      liveRecords(t)
        .filter((r) => r.type === 'max_weight')
        .map((r) => [r.session, r.prev]),
    ).toEqual([['W3', 105]]);
    const badges = await t.repos.records.badges();
    expect(badges.find((b) => b.key === 'first_workout')?.sourceId).not.toBe(w1.id);
  });

  it('changing the e1RM formula rebuilds e1RM records', async () => {
    const t = await createTestRepos();
    await logWorkout(t, [bench([100, 5])]);
    await logWorkout(t, [bench([95, 8])]);
    const epley = liveRecords(t).find((r) => r.type === 'e1rm')!.value;
    await t.repos.profile.update({ e1rmFormula: 'brzycki' });
    await t.repos.records.rebuildAll();
    const brzycki = liveRecords(t).find((r) => r.type === 'e1rm')!.value;
    expect(epley).toBeCloseTo(95 * (1 + 8 / 30), 6);
    expect(brzycki).toBeCloseTo((95 * 36) / 29, 6);
  });
});

describe('history browsing', () => {
  it('lists newest first with exercise names, record counts and paging', async () => {
    const t = await createTestRepos();
    await logWorkout(
      t,
      [bench([100, 5]), { exerciseId: SQUAT, sets: [{ weightKg: 140, reps: 3 }] }],
      { name: 'Heavy day' },
    );
    await logWorkout(t, [bench([105, 5])], { name: 'Push' });
    await logWorkout(t, [{ exerciseId: PULLUP, sets: [{ reps: 10 }] }], { name: 'Pull' });
    const all = await t.repos.history.list();
    expect(all.map((h) => h.name)).toEqual(['Pull', 'Push', 'Heavy day']);
    expect(all[2]!.exerciseNames).toEqual(['Barbell Bench Press', 'Barbell Back Squat']);
    expect(all[1]!.recordCount).toBeGreaterThan(0);
    expect(all[1]!.durationMs).toBe(60 * 60_000);
    expect((await t.repos.history.list({}, { limit: 2, offset: 2 })).map((h) => h.name)).toEqual([
      'Heavy day',
    ]);
  });

  it('searches by workout name or exercise name, and filters by exercise and dates', async () => {
    const t = await createTestRepos();
    const a = await logWorkout(t, [bench([100, 5])], { name: 'Upper A' });
    const b = await logWorkout(t, [{ exerciseId: SQUAT, sets: [{ weightKg: 100, reps: 5 }] }], {
      name: 'Legs',
    });
    expect((await t.repos.history.list({ search: 'upper' })).map((h) => h.id)).toEqual([a.id]);
    expect((await t.repos.history.list({ search: 'squat' })).map((h) => h.id)).toEqual([b.id]);
    expect((await t.repos.history.list({ search: 'barbell press' })).map((h) => h.id)).toEqual([
      a.id,
    ]);
    expect((await t.repos.history.list({ exerciseId: SQUAT })).map((h) => h.id)).toEqual([b.id]);
    expect((await t.repos.history.list({ from: b.startedAt })).map((h) => h.id)).toEqual([b.id]);
    expect((await t.repos.history.list({ to: a.startedAt })).map((h) => h.id)).toEqual([a.id]);
    expect(await t.repos.history.list({ search: 'nothing-matches' })).toEqual([]);
  });

  it('active workouts are not part of history and cannot be edited through it', async () => {
    const t = await createTestRepos();
    const id = await t.repos.sessions.start();
    expect(await t.repos.history.list()).toEqual([]);
    await expect(t.repos.history.updateTimes(id, 1, 2)).rejects.toThrow('unfinished');
  });
});

describe('history editing', () => {
  it('adds and deletes sets, adds and deletes exercises, keeps positions', async () => {
    const t = await createTestRepos();
    const w = await logWorkout(t, [bench([100, 5], [100, 5])]);
    const se = w.exercises[0]!;
    await t.repos.history.addSet(se.id, { weightKg: 90, reps: 8 });
    let v = (await t.repos.sessions.get(w.id))!;
    expect(v.exercises[0]!.sets.map((s) => [s.position, s.weightKg, s.isCompleted])).toEqual([
      [0, 100, true],
      [1, 100, true],
      [2, 90, true],
    ]);
    expect(v.totalVolumeKg).toBe(1720);
    await t.repos.history.deleteSet(v.exercises[0]!.sets[0]!.id);
    v = (await t.repos.sessions.get(w.id))!;
    expect(v.exercises[0]!.sets.map((s) => s.position)).toEqual([0, 1]);

    const [added] = await t.repos.history.addExercises(w.id, [SQUAT]);
    await t.repos.history.addSet(added!, { weightKg: 120, reps: 5 });
    v = (await t.repos.sessions.get(w.id))!;
    expect(v.exercises.map((e) => [e.name, e.skipped])).toEqual([
      ['Barbell Bench Press', false],
      ['Barbell Back Squat', false],
    ]);
    expect(v.totalSets).toBe(3);
    await t.repos.history.deleteExercise(added!);
    expect((await t.repos.sessions.get(w.id))!.exercises).toHaveLength(1);
  });

  it('validates edits', async () => {
    const t = await createTestRepos();
    const w = await logWorkout(t, [bench([100, 5])]);
    const setId = w.exercises[0]!.sets[0]!.id;
    await expect(t.repos.history.updateSet(setId, { reps: 0 })).rejects.toThrow(ValidationError);
    await expect(t.repos.history.updateSet(setId, { weightKg: null })).rejects.toThrow('weight');
    await expect(t.repos.history.addSet(w.exercises[0]!.id, { weightKg: 50 })).rejects.toThrow(
      'rep',
    );
    await expect(t.repos.history.updateSet('nope', { reps: 5 })).rejects.toThrow(NotFoundError);
    await expect(t.repos.history.updateTimes(w.id, w.startedAt, w.startedAt - 1)).rejects.toThrow(
      'after',
    );
    await expect(
      t.repos.history.updateTimes(w.id, w.startedAt, w.startedAt + 25 * 3_600_000),
    ).rejects.toThrow('24 hours');
  });

  it('moves a workout in time and keeps paused time within the duration', async () => {
    const t = await createTestRepos();
    const w = await logWorkout(t, [bench([100, 5])]);
    const start = w.startedAt - 7 * 86_400_000;
    await t.repos.history.updateTimes(w.id, start, start + 30 * 60_000);
    const [item] = await t.repos.history.list();
    expect(item).toMatchObject({ startedAt: start, durationMs: 30 * 60_000 });
  });
});

describe('analytics', () => {
  it('per-workout points and exercise progression', async () => {
    const t = await createTestRepos();
    await logWorkout(t, [
      {
        exerciseId: BENCH,
        sets: [
          { weightKg: 60, reps: 10, warmup: true },
          { weightKg: 100, reps: 5 },
          { weightKg: 90, reps: 8 },
        ],
      },
    ]);
    await logWorkout(t, [bench([105, 3])]);
    const points = await t.repos.analytics.exerciseSeries(BENCH, { from: 0, to: t.now() });
    expect(points).toHaveLength(2);
    expect(points[0]).toMatchObject({
      topWeightKg: 100,
      topWeightReps: 5,
      maxReps: 8,
      volumeKg: 1220,
      sets: 2,
      reps: 13,
    });
    // 100×5 → 116.7 beats 90×8 → 114; the warm-up is ignored.
    expect(points[0]!.bestE1rm).toBeCloseTo(100 * (1 + 5 / 30), 6);
    const stats = await t.repos.analytics.exerciseStats(BENCH);
    expect(stats).toMatchObject({ timesPerformed: 2, totalVolumeKg: 1220 + 315, totalSets: 3 });
    expect(stats.bestWeight).toMatchObject({ weightKg: 105, reps: 3 });
    expect(stats.bestReps?.reps).toBe(8);
    const sessions = await t.repos.analytics.sessions({ from: 0, to: t.now() });
    expect(sessions.map((s) => s.volumeKg)).toEqual([1220, 315]);
  });
});

describe('working sets per muscle', () => {
  it('counts completed working sets by primary muscle within the range', async () => {
    const t = await createTestRepos();
    const start = t.now();
    await logWorkout(t, [
      {
        exerciseId: BENCH,
        sets: [
          { weightKg: 60, reps: 10, warmup: true },
          { weightKg: 100, reps: 5 },
          { weightKg: 100, reps: 5 },
        ],
      },
      { exerciseId: SQUAT, sets: [{ weightKg: 140, reps: 5 }] },
    ]);
    const firstEnd = t.now() - 1; // the next workout starts exactly at t.now()
    await logWorkout(t, [bench([100, 5], [100, 5], [100, 4])]);
    const all = await t.repos.analytics.muscleSets({ from: start, to: t.now() });
    // Warm-ups never count; most-trained muscle first.
    expect(all).toEqual([
      { muscle: 'chest', sets: 5 },
      { muscle: 'quadriceps', sets: 1 },
    ]);
    // Ranges are by workout start.
    expect(await t.repos.analytics.muscleSets({ from: start, to: firstEnd })).toEqual([
      { muscle: 'chest', sets: 2 },
      { muscle: 'quadriceps', sets: 1 },
    ]);
    // Deleted workouts disappear.
    const latest = (await t.repos.history.list())[0]!;
    await t.repos.history.deleteWorkout(latest.id);
    expect(await t.repos.analytics.muscleSets({ from: start, to: t.now() })).toEqual([
      { muscle: 'chest', sets: 2 },
      { muscle: 'quadriceps', sets: 1 },
    ]);
  });
});

describe('live workout context', () => {
  it('each exercise carries its last two workouts and all-time bests', async () => {
    const t = await createTestRepos();
    await logWorkout(t, [bench([100, 5])]);
    await logWorkout(t, [bench([102.5, 4])]);
    await logWorkout(t, [bench([95, 10])]);
    const id = await t.repos.sessions.start();
    await t.repos.sessions.addExercises(id, [BENCH]);
    const ex = (await t.repos.sessions.get(id))!.exercises[0]!;
    expect(ex.recent.map((r) => r.sets[0]!.weightKg)).toEqual([95, 102.5]);
    expect(ex.previous).toEqual([{ weightKg: 95, reps: 10, durationSeconds: null }]);
    expect(ex.bests.maxWeightKg).toBe(102.5);
    expect(ex.bests.bestE1rm).toBeCloseTo(95 * (1 + 10 / 30), 6);
  });

  it('an old workout compares only against workouts before it', async () => {
    const t = await createTestRepos();
    const w1 = await logWorkout(t, [bench([100, 5])]);
    await logWorkout(t, [bench([110, 5])]);
    const old = (await t.repos.sessions.get(w1.id))!.exercises[0]!;
    expect(old.previous).toEqual([]);
    expect(old.bests.maxWeightKg).toBeNull();
  });
});

describe('body metrics', () => {
  it('records measurements with bounds and shows latest and previous', async () => {
    const t = await createTestRepos();
    const types = await t.repos.body.listTypes();
    expect(types.map((x) => x.name)).toEqual([
      'Body Weight',
      'Body Fat',
      'Waist',
      'Chest',
      'Arm',
      'Thigh',
    ]);
    const bw = types[0]!.id;
    await t.repos.body.addEntry(bw, 82, t.now() - 86_400_000);
    await t.repos.body.addEntry(bw, 81.4, t.now());
    const after = (await t.repos.body.listTypes())[0]!;
    expect(after.latest?.value).toBe(81.4);
    expect(after.previous?.value).toBe(82);
    await expect(t.repos.body.addEntry(bw, 800, t.now())).rejects.toThrow('between');
    await expect(t.repos.body.addEntry(bw, 80, t.now() + 86_400_000)).rejects.toThrow('future');
    expect((await t.repos.body.entries(bw)).map((e) => e.value)).toEqual([82, 81.4]);
  });

  it('a new body weight is snapshotted into the next workout for bodyweight volume', async () => {
    const t = await createTestRepos();
    const types = await t.repos.body.listTypes();
    await t.repos.body.addEntry(types[0]!.id, 80, t.now());
    const w = await logWorkout(t, [{ exerciseId: PULLUP, sets: [{ reps: 10 }] }]);
    expect(w.totals.volumeKg).toBe(800);
  });

  it('custom measurement types can be created and deleted; built-ins cannot', async () => {
    const t = await createTestRepos();
    const id = await t.repos.body.createType({ name: 'Calf', kind: 'length' });
    await expect(t.repos.body.createType({ name: 'calf', kind: 'length' })).rejects.toThrow(
      'exists',
    );
    await t.repos.body.addEntry(id, 40, t.now());
    await t.repos.body.deleteType(id);
    expect((await t.repos.body.listTypes()).some((x) => x.name === 'Calf')).toBe(false);
    const builtin = (await t.repos.body.listTypes())[0]!.id;
    await expect(t.repos.body.deleteType(builtin)).rejects.toThrow('cannot');
  });
});
