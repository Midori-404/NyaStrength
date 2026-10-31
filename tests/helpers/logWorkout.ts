import type { createTestRepos } from './testRepos';

type T = Awaited<ReturnType<typeof createTestRepos>>;
export type LoggedSet = {
  weightKg?: number | null;
  reps?: number | null;
  durationSeconds?: number | null;
  warmup?: boolean;
};

/**
 * Logs and finishes a workout through the real repositories: one entry per exercise with the
 * sets to complete. Advances the clock by `durationMin` before finishing.
 */
export async function logWorkout(
  t: T,
  entries: { exerciseId: string; sets: LoggedSet[] }[],
  options: { name?: string; durationMin?: number } = {},
) {
  const id = await t.repos.sessions.start({ name: options.name ?? 'Workout' });
  await t.repos.sessions.addExercises(
    id,
    entries.map((e) => e.exerciseId),
  );
  const view = (await t.repos.sessions.get(id))!;
  for (const [i, entry] of entries.entries()) {
    const ex = view.exercises[i]!;
    // Match the planned set count.
    while (ex.sets.length < entry.sets.length)
      ex.sets.push({ id: await t.repos.sessions.addSet(ex.id) } as never);
    for (const [j, s] of entry.sets.entries()) {
      const setId = ex.sets[j]!.id;
      if (s.warmup) await t.repos.sessions.updateSet(setId, { setType: 'warmup' });
      await t.repos.sessions.completeSet(setId, {
        weightKg: s.weightKg ?? null,
        reps: s.reps ?? null,
        durationSeconds: s.durationSeconds ?? null,
      });
    }
  }
  t.advance((options.durationMin ?? 60) * 60_000);
  const summary = await t.repos.sessions.finish(id);
  t.advance(24 * 3_600_000); // next workout tomorrow
  return summary;
}
