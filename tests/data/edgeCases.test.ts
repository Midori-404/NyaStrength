/**
 * Edge cases: workouts across midnight, international text through exports, name limits.
 */
import { groupWeekDays, weekBounds } from '@/core/analytics/week';
import { parseBackup } from '@/data/repositories/dataRepository';
import { builtinIds } from '@/lib/deterministicIds';
import { ValidationError } from '@/lib/errors';
import { logWorkout } from '../helpers/logWorkout';
import { createTestRepos } from '../helpers/testRepos';

const BENCH = builtinIds.exercise('barbell-bench-press');

const exercise = (name: string) => ({
  name,
  primaryMuscle: 'chest' as const,
  secondaryMuscles: [],
  equipment: 'barbell' as const,
  category: 'compound' as const,
  movementPattern: 'horizontal_push' as const,
  loadType: 'weight_reps' as const,
  instructions: [],
  isUnilateral: false,
});

describe('edge cases', () => {
  it('a workout that runs past midnight belongs to the day it started', async () => {
    const t = await createTestRepos();
    await logWorkout(t, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    const w = (await t.repos.history.list())[0]!;
    const start = new Date(2026, 9, 28, 23, 30).getTime();
    await t.repos.history.updateTimes(w.id, start, start + 90 * 60_000); // ends 01:00 next day
    const moved = (await t.repos.history.list())[0]!;
    expect(moved.durationMs).toBe(90 * 60_000);
    const days = groupWeekDays(weekBounds(start, 1).start, [moved]);
    expect(days.map((d) => d.workouts.length)).toEqual([0, 0, 1, 0, 0, 0, 0]); // Wednesday
    const between = await t.repos.history.between(
      new Date(2026, 9, 28).getTime(),
      new Date(2026, 9, 29).getTime() - 1,
    );
    expect(between.map((h) => h.id)).toEqual([w.id]);
  });

  it('accents, emoji and other scripts survive CSV export and backup', async () => {
    const t = await createTestRepos();
    const name = 'Développé couché 💪 ベンチ';
    const id = await t.repos.exercises.create(exercise(name));
    await logWorkout(t, [{ exerciseId: id, sets: [{ weightKg: 60, reps: 8 }] }], {
      name: 'Día de pecho',
    });
    const csv = await t.repos.data.workoutsCsv('kg');
    expect(csv.startsWith('﻿')).toBe(true);
    expect(csv).toContain(`Día de pecho,`);
    expect(csv).toContain(`,${name},1,working,60,8`);
    const backup = parseBackup(JSON.stringify(await t.repos.data.exportBackup()));
    const fresh = await createTestRepos();
    await fresh.repos.data.restoreBackup(backup);
    expect((await fresh.repos.exercises.list({ customOnly: true }))[0]?.name).toBe(name);
    expect((await fresh.repos.history.list())[0]?.name).toBe('Día de pecho');
  });

  it('names are trimmed and limited to 100 characters', async () => {
    const t = await createTestRepos();
    const ok = await t.repos.exercises.create(exercise(`  ${'x'.repeat(100)}  `));
    expect((await t.repos.exercises.get(ok))?.name).toHaveLength(100);
    await expect(t.repos.exercises.create(exercise('y'.repeat(101)))).rejects.toThrow(
      ValidationError,
    );
    await expect(
      t.repos.routines.createProgram({ name: 'z'.repeat(101), splitType: 'custom' }),
    ).rejects.toThrow(ValidationError);
  });
});
