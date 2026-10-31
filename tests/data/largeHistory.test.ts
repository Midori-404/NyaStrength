/**
 * Performance with a large history: ~3 years of training, 3 workouts a week,
 * 4 exercises × 4 sets each (≈ 470 workouts, ≈ 7,500 sets). Data is inserted directly with
 * SQL for speed; every query under test then runs through the real repositories.
 */
import { builtinIds } from '@/lib/deterministicIds';
import { newId } from '@/lib/ids';
import { TEST_NOW } from '../helpers/testDb';
import { createTestRepos } from '../helpers/testRepos';

jest.setTimeout(120_000);

const LIFTS = ['barbell-bench-press', 'barbell-back-squat', 'barbell-deadlift', 'barbell-row'].map(
  (s) => builtinIds.exercise(s),
);

async function seedHistory() {
  const t = await createTestRepos(TEST_NOW);
  const start = TEST_NOW - 3 * 365 * 86_400_000;
  const insertSession = t.sqlite.prepare(
    `insert into workout_sessions (id, name, status, started_at, ended_at, total_paused_ms, total_volume_kg, total_sets, total_reps, created_at, updated_at, _dirty)
     values (?, ?, 'completed', ?, ?, 0, ?, ?, ?, ?, ?, 0)`,
  );
  const insertExercise = t.sqlite.prepare(
    `insert into workout_session_exercises (id, session_id, exercise_id, position, created_at, updated_at, _dirty) values (?, ?, ?, ?, ?, ?, 0)`,
  );
  const insertSet = t.sqlite.prepare(
    `insert into workout_sets (id, session_exercise_id, position, set_type, weight_kg, reps, is_completed, completed_at, created_at, updated_at, _dirty)
     values (?, ?, ?, 'working', ?, ?, 1, ?, ?, ?, 0)`,
  );
  let sessions = 0;
  let sets = 0;
  t.sqlite.transaction(() => {
    for (let at = start; at < TEST_NOW - 86_400_000; at += Math.round((7 / 3) * 86_400_000)) {
      const id = newId();
      const progress = (at - start) / (TEST_NOW - start); // slowly getting stronger
      let volume = 0;
      let reps = 0;
      const rows: (() => void)[] = [];
      LIFTS.forEach((exerciseId, position) => {
        const se = newId();
        rows.push(() => insertExercise.run(se, id, exerciseId, position, at, at));
        for (let k = 0; k < 4; k++) {
          const w =
            Math.round((60 + position * 20 + progress * 50 + ((sessions + k) % 3) * 2.5) / 2.5) *
            2.5;
          const r = 5 + ((sessions + k) % 4);
          volume += w * r;
          reps += r;
          rows.push(() => insertSet.run(newId(), se, k, w, r, at, at, at));
          sets++;
        }
      });
      insertSession.run(
        id,
        `Workout ${sessions + 1}`,
        at,
        at + 3_600_000,
        volume,
        16,
        reps,
        at,
        at,
      );
      rows.forEach((f) => f());
      sessions++;
    }
  })();
  return { t, sessions, sets };
}

async function timed<T>(label: string, budgetMs: number, fn: () => Promise<T>): Promise<T> {
  const t0 = performance.now();
  const result = await fn();
  const ms = performance.now() - t0;
  console.warn(`${label}: ${ms.toFixed(0)} ms (budget ${budgetMs} ms)`);
  expect(ms).toBeLessThan(budgetMs);
  return result;
}

it('stays fast with three years of history', async () => {
  const { t, sessions, sets } = await seedHistory();
  expect(sessions).toBeGreaterThan(450);
  expect(sets).toBeGreaterThan(7000);
  const all = { from: 0, to: TEST_NOW };

  await timed('rebuild all records and badges', 15_000, () => t.repos.records.rebuildAll());
  const records = await t.repos.records.recent(1000);
  expect(records.length).toBeGreaterThan(20);
  expect((await t.repos.records.badges()).map((b) => b.key)).toEqual(
    expect.arrayContaining(['workouts_250', 'streak_26']),
  );

  const points = await timed('workout timeline (all)', 1500, () => t.repos.analytics.sessions(all));
  expect(points).toHaveLength(sessions);
  const series = await timed('exercise series (all)', 1500, () =>
    t.repos.analytics.exerciseSeries(LIFTS[0]!, all),
  );
  expect(series).toHaveLength(sessions);
  expect(series[series.length - 1]!.topWeightKg).toBeGreaterThan(series[0]!.topWeightKg!);
  await timed('exercise stats', 1500, () => t.repos.analytics.exerciseStats(LIFTS[2]!));
  const page = await timed('history first page', 1000, () => t.repos.history.list());
  expect(page).toHaveLength(30);
  expect(page[0]!.exerciseNames).toHaveLength(4);
  await timed('history search', 1500, () => t.repos.history.list({ search: 'deadlift' }));

  // Starting a workout loads previous performance + bests from the whole history.
  const id = await t.repos.sessions.start();
  await timed('add 4 exercises to a new workout', 1500, () =>
    t.repos.sessions.addExercises(id, LIFTS),
  );
  const view = await timed('load active workout', 1000, () => t.repos.sessions.get(id));
  expect(view!.exercises[0]!.recent).toHaveLength(2);
  expect(view!.exercises[0]!.bests.maxWeightKg).toBeGreaterThan(100);
});
