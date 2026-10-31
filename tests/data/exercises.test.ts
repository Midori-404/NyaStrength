import { builtinIds } from '@/lib/deterministicIds';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { createTestRepos } from '../helpers/testRepos';

const BENCH = builtinIds.exercise('barbell-bench-press');

const custom = {
  name: 'Landmine Press',
  primaryMuscle: 'shoulders' as const,
  secondaryMuscles: ['triceps' as const, 'shoulders' as const, 'triceps' as const],
  equipment: 'barbell' as const,
  category: 'compound' as const,
  movementPattern: 'vertical_push' as const,
  loadType: 'weight_reps' as const,
  instructions: ['Hold the end of the bar', 'Press up and forward'],
  isUnilateral: true,
};

describe('exercise library', () => {
  it('searches by every word, case-insensitively', async () => {
    const { repos } = await createTestRepos();
    const names = (await repos.exercises.list({ search: 'BENCH barbell' })).map((e) => e.name);
    expect(names).toContain('Barbell Bench Press');
    expect(names.every((n) => /bench/i.test(n) && /barbell/i.test(n))).toBe(true);
    expect(await repos.exercises.list({ search: 'zzzz-no-match' })).toEqual([]);
  });

  it('filters by muscle (primary first) and equipment', async () => {
    const { repos } = await createTestRepos();
    const chest = await repos.exercises.list({ muscles: ['chest'], equipment: ['dumbbell'] });
    expect(chest.length).toBeGreaterThan(5);
    expect(chest.every((e) => e.equipment === 'dumbbell')).toBe(true);
    expect(
      chest.every((e) => e.primaryMuscle === 'chest' || e.secondaryMuscles.includes('chest')),
    ).toBe(true);
    const firstSecondary = chest.findIndex((e) => e.primaryMuscle !== 'chest');
    if (firstSecondary >= 0) {
      expect(chest.slice(firstSecondary).every((e) => e.primaryMuscle !== 'chest')).toBe(true);
    }
  });

  it('favourites are idempotent and filterable', async () => {
    const t = await createTestRepos();
    await t.repos.exercises.setFavorite(BENCH, true);
    await t.repos.exercises.setFavorite(BENCH, true);
    const favs = await t.repos.exercises.list({ favoritesOnly: true });
    expect(favs.map((f) => f.id)).toEqual([BENCH]);
    expect((await t.repos.exercises.get(BENCH))?.isFavorite).toBe(true);
    await t.repos.exercises.setFavorite(BENCH, false);
    expect(await t.repos.exercises.list({ favoritesOnly: true })).toEqual([]);
    await t.repos.exercises.setFavorite(BENCH, true); // re-favourite revives the same row
    const rows = t.sqlite.prepare('select count(*) n from exercise_favorites').get() as {
      n: number;
    };
    expect(rows.n).toBe(1);
    await expect(t.repos.exercises.setFavorite('nope', true)).rejects.toThrow(NotFoundError);
  });

  it('filters to custom exercises only, combined with other filters', async () => {
    const t = await createTestRepos();
    expect(await t.repos.exercises.list({ customOnly: true })).toEqual([]);
    const id = await t.repos.exercises.create(custom);
    const own = await t.repos.exercises.list({ customOnly: true });
    expect(own.map((e) => e.id)).toEqual([id]);
    expect(own[0]!.isBuiltin).toBe(false);
    expect(await t.repos.exercises.list({ customOnly: true, muscles: ['shoulders'] })).toHaveLength(
      1,
    );
    expect(await t.repos.exercises.list({ customOnly: true, muscles: ['quadriceps'] })).toEqual([]);
    expect(await t.repos.exercises.list({ customOnly: true, search: 'landmine' })).toHaveLength(1);
    expect(await t.repos.exercises.list({ customOnly: true, search: 'bench' })).toEqual([]);
    // Built-ins are still listed without the filter.
    expect((await t.repos.exercises.list({ search: 'landmine press' })).length).toBeGreaterThan(0);
  });

  it('creates custom exercises with validation and unique names', async () => {
    const t = await createTestRepos();
    const id = await t.repos.exercises.create(custom);
    const ex = await t.repos.exercises.get(id);
    expect(ex).toMatchObject({
      name: 'Landmine Press',
      isBuiltin: false,
      secondaryMuscles: ['triceps'],
    });
    expect(t.events).toContainEqual(['exercises']);
    await expect(t.repos.exercises.create({ ...custom, name: 'landmine press' })).rejects.toThrow(
      'already exists',
    );
    await expect(t.repos.exercises.create({ ...custom, name: '  ' })).rejects.toThrow(
      ValidationError,
    );
    await expect(
      t.repos.exercises.create({ ...custom, name: 'Barbell Bench Press' }),
    ).rejects.toThrow('already exists');
  });

  it('edits custom exercises but never built-ins', async () => {
    const t = await createTestRepos();
    const id = await t.repos.exercises.create(custom);
    await t.repos.exercises.update(id, { ...custom, name: 'Landmine Press (Half Kneeling)' });
    expect((await t.repos.exercises.get(id))?.name).toBe('Landmine Press (Half Kneeling)');
    await expect(t.repos.exercises.update(BENCH, custom)).rejects.toThrow('cannot be changed');
  });

  it('deletes unused custom exercises and archives used ones', async () => {
    const t = await createTestRepos();
    const unused = await t.repos.exercises.create(custom);
    expect(await t.repos.exercises.remove(unused)).toBe('deleted');
    expect(await t.repos.exercises.get(unused)).toBeNull();

    const used = await t.repos.exercises.create({ ...custom, name: 'Used Lift' });
    const sessionId = await t.repos.sessions.start();
    await t.repos.sessions.addExercises(sessionId, [used]);
    expect(await t.repos.exercises.remove(used)).toBe('archived');
    expect((await t.repos.exercises.list({ search: 'Used Lift' })).length).toBe(0);
    expect(
      (await t.repos.exercises.list({ search: 'Used Lift', includeArchived: true })).length,
    ).toBe(1);
    await t.repos.exercises.unarchive(used);
    expect((await t.repos.exercises.list({ search: 'Used Lift' })).length).toBe(1);
  });
});
