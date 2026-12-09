/**
 * Finishing idle workouts: real repositories with a controllable clock.
 */
import { finishIfIdle } from '@/features/workout/idleFinish';
import { BENCH } from '../helpers/seedWorkouts';
import { createTestRepos } from '../helpers/testRepos';

const MIN = 60_000;
type T = Awaited<ReturnType<typeof createTestRepos>>;

async function setIdle(t: T, minutes: number | null) {
  const p = (await t.repos.profile.get()).trainingPrefs;
  await t.repos.profile.update({ trainingPrefs: { ...p, autoFinishIdleMinutes: minutes } });
}

/** Starts a workout with one bench exercise of `sets` empty sets; returns helpers. */
async function startWorkout(t: T, sets = 3) {
  const id = await t.repos.sessions.start({ name: 'Push' });
  await t.repos.sessions.addExercises(id, [BENCH]);
  const ex = (await t.repos.sessions.get(id))!.exercises[0]!;
  while ((await t.repos.sessions.get(id))!.exercises[0]!.sets.length < sets) {
    await t.repos.sessions.addSet(ex.id);
  }
  const setIds = (await t.repos.sessions.get(id))!.exercises[0]!.sets.map((s) => s.id);
  const complete = (i: number) =>
    t.repos.sessions.completeSet(setIds[i]!, { weightKg: 100, reps: 5 });
  return { id, setIds, complete };
}

describe('finishing idle workouts', () => {
  it('a workout at 1:50 when activity stopped, idle 30 min, is saved as 1:50 (not 2:20)', async () => {
    const t = await createTestRepos();
    await setIdle(t, 30);
    const w = await startWorkout(t);
    t.advance(60 * MIN);
    await w.complete(0);
    t.advance(50 * MIN);
    await w.complete(1); // last activity: 1 h 50 min in

    t.advance(29 * MIN);
    expect(await finishIfIdle(t.repos, t.now())).toBeNull(); // not yet
    t.advance(1 * MIN);
    const done = await finishIfIdle(t.repos, t.now());

    expect(done?.idleMinutes).toBe(30);
    expect(done?.summary.durationMs).toBe(110 * MIN);
    expect(await t.repos.sessions.getActive()).toBeNull();
    const [item] = await t.repos.history.list();
    expect(item!.durationMs).toBe(110 * MIN);
    expect(item!.endedAt! - item!.startedAt).toBe(110 * MIN);
  });

  it('any change counts as activity: editing a set restarts the idle time', async () => {
    const t = await createTestRepos();
    await setIdle(t, 30);
    const w = await startWorkout(t);
    await w.complete(0);
    t.advance(25 * MIN);
    await t.repos.sessions.updateSet(w.setIds[1]!, { weightKg: 105 }); // typing the next set
    t.advance(25 * MIN); // 50 min since the completed set, 25 since the edit
    expect(await finishIfIdle(t.repos, t.now())).toBeNull();
  });

  it('a pause is not counted: resuming is activity, and the paused time stays out', async () => {
    const t = await createTestRepos();
    await setIdle(t, 30);
    const w = await startWorkout(t);
    t.advance(20 * MIN);
    await w.complete(0);
    t.advance(10 * MIN);
    await t.repos.sessions.pause(w.id);
    t.advance(60 * MIN); // a long pause: paused workouts are never finished
    expect(await finishIfIdle(t.repos, t.now())).toBeNull();
    await t.repos.sessions.resume(w.id);
    t.advance(10 * MIN);
    await w.complete(1); // 40 min of training (20 + 10 + 10)
    t.advance(31 * MIN);
    const done = await finishIfIdle(t.repos, t.now());
    expect(done?.summary.durationMs).toBe(40 * MIN);
  });

  it('leaves the workout open when off, or when nothing was completed', async () => {
    const t = await createTestRepos();
    await setIdle(t, null);
    const w = await startWorkout(t);
    await w.complete(0);
    t.advance(10 * 60 * MIN);
    expect(await finishIfIdle(t.repos, t.now())).toBeNull();

    const empty = await createTestRepos();
    await setIdle(empty, 15);
    await startWorkout(empty);
    empty.advance(5 * 60 * MIN);
    expect(await finishIfIdle(empty.repos, empty.now())).toBeNull();
    expect(await empty.repos.sessions.getActive()).not.toBeNull();
  });

  it('finish refuses an end time before the start or in the future', async () => {
    const t = await createTestRepos();
    const w = await startWorkout(t);
    await w.complete(0);
    await expect(t.repos.sessions.finish(w.id, { endedAt: t.now() - 1 })).rejects.toThrow(
      /end time/,
    );
    await expect(t.repos.sessions.finish(w.id, { endedAt: t.now() + MIN })).rejects.toThrow(
      /end time/,
    );
  });
});
