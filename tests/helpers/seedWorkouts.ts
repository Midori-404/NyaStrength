import type { Repositories } from '@/data/repositories';
import { builtinIds } from '@/lib/deterministicIds';

export const BENCH = builtinIds.exercise('barbell-bench-press');
export const SQUAT = builtinIds.exercise('barbell-back-squat');

/**
 * Logs finished workouts through the real repositories at specific times (the services
 * clock is Date.now, so sessions are moved to the requested start with updateTimes).
 */
export async function seedWorkout(
  repos: Repositories,
  name: string,
  startedAt: number,
  entries: { exerciseId: string; sets: [number, number][] }[],
) {
  const id = await repos.sessions.start({ name });
  await repos.sessions.addExercises(
    id,
    entries.map((e) => e.exerciseId),
  );
  const view = (await repos.sessions.get(id))!;
  for (const [i, entry] of entries.entries()) {
    const ex = view.exercises[i]!;
    const ids = ex.sets.map((s) => s.id);
    while (ids.length < entry.sets.length) ids.push(await repos.sessions.addSet(ex.id));
    for (const [j, [weightKg, reps]] of entry.sets.entries()) {
      await repos.sessions.completeSet(ids[j]!, { weightKg, reps });
    }
  }
  await repos.sessions.finish(id);
  await repos.history.updateTimes(id, startedAt, startedAt + 3_600_000);
  return id;
}
