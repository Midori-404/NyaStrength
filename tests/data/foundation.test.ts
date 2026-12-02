import { eq } from 'drizzle-orm';
import { z } from 'zod';

import { ChangeBus, overlaps } from '@/data/events';
import { createAppQueryClient } from '@/data/queries/queryClient';
import { profile } from '@/db/schema';
import { PROFILE_ID } from '@/db/seed/builtins';
import { ValidationError } from '@/lib/errors';
import { bundle } from '../helpers/testDb';
import { createTestRepos } from '../helpers/testRepos';

async function profileRow(t: Awaited<ReturnType<typeof createTestRepos>>) {
  return (await t.db.select().from(profile).where(eq(profile.id, PROFILE_ID)).get())!;
}

describe('profile repository', () => {
  it('returns validated defaults', async () => {
    const { repos } = await createTestRepos();
    const p = await repos.profile.get();
    expect(p.unitSystem).toBe('kg');
    expect(p.equipment.plates.kg.plates.map((pl) => pl.weight)).toEqual([
      25, 20, 15, 10, 5, 2.5, 1.25, 0.5,
    ]);
    expect(p.equipment.plates.lb.barWeight).toBe(45);
  });

  it('persists updates, stamps updated_at, marks dirty and emits after commit', async () => {
    const t = await createTestRepos();
    await t.db.update(profile).set({ dirty: false }).run();
    const later = t.advance(60_000);
    const updated = await t.repos.profile.update({ unitSystem: 'lb', defaultRestSeconds: 90 });
    expect(updated.unitSystem).toBe('lb');
    expect(updated.defaultRestSeconds).toBe(90);
    const row = await profileRow(t);
    expect(row.updatedAt).toBe(later);
    expect(row.dirty).toBe(true);
    expect(t.events).toEqual([['profile']]);
  });

  it('rejects invalid input without writing or emitting anything', async () => {
    const t = await createTestRepos();
    const before = await t.repos.profile.get();
    await expect(t.repos.profile.update({ defaultRestSeconds: -5 })).rejects.toThrow(
      ValidationError,
    );
    await expect(t.repos.profile.update({ unitSystem: 'stone' as never })).rejects.toThrow(
      ValidationError,
    );
    await expect(t.repos.profile.update({ heightCm: 20 })).rejects.toThrow(ValidationError);
    await expect(
      t.repos.profile.update({ unknownField: 1 } as unknown as Parameters<
        typeof t.repos.profile.update
      >[0]),
    ).rejects.toThrow(ValidationError);
    expect(await t.repos.profile.get()).toEqual(before);
    expect(t.events).toHaveLength(0);
  });

  it('reports field-level validation messages', async () => {
    const t = await createTestRepos();
    const error = await t.repos.profile.update({ defaultRestSeconds: 99999 }).catch((e) => e);
    expect(error).toBeInstanceOf(ValidationError);
    expect(Object.keys((error as ValidationError).fieldErrors)).toEqual(['defaultRestSeconds']);
  });

  it('falls back to defaults when stored JSON is corrupt', async () => {
    const t = await createTestRepos();
    await t.db
      .update(profile)
      .set({ equipment: { nonsense: true } as never, trainingPrefs: 'garbage' as never })
      .run();
    const p = await t.repos.profile.get();
    expect(p.equipment.plates.kg.barWeight).toBe(20);
    expect(p.trainingPrefs.autoStartRestTimer).toBe(true);
  });

  it('recreates the profile row if it is missing', async () => {
    const t = await createTestRepos();
    await t.db.delete(profile).run();
    expect((await t.repos.profile.get()).unitSystem).toBe('kg');
  });
});

describe('kv repository', () => {
  it('round-trips validated values and survives bad data', async () => {
    const { repos } = await createTestRepos();
    const schema = z.object({ endsAt: z.number() });
    expect(await repos.kv.get('timer', schema)).toBeNull();
    await repos.kv.set('timer', { endsAt: 123 });
    expect(await repos.kv.get('timer', schema)).toEqual({ endsAt: 123 });
    await repos.kv.set('timer', { endsAt: 'soon' });
    expect(await repos.kv.get('timer', schema)).toBeNull();
    await repos.kv.delete('timer');
    expect(await repos.kv.get('timer', schema)).toBeNull();
  });
});

describe('diagnostics repository', () => {
  it('reports migration and seed status', async () => {
    const { repos } = await createTestRepos();
    const info = await repos.diagnostics.getDatabaseInfo();
    expect(info.migrationsApplied).toBe(bundle.journal.entries.length);
    expect(info.seedVersion).toBe(1);
    expect(info.builtinExercises).toBeGreaterThan(500);
    expect(info.customExercises).toBe(0);
  });
});

describe('change bus', () => {
  it('delivers events, supports unsubscribe and isolates failing listeners', () => {
    const bus = new ChangeBus();
    const seen: string[][] = [];
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => {});
    bus.subscribe(() => {
      throw new Error('boom');
    });
    const off = bus.subscribe((t) => seen.push([...t]));
    bus.emit(['workout_sets', 'workout_sets', 'workout_sessions']);
    bus.emit([]);
    off();
    bus.emit(['profile']);
    expect(seen).toEqual([['workout_sets', 'workout_sessions']]);
    expect(errorSpy).toHaveBeenCalled();
    errorSpy.mockRestore();
  });

  it('computes overlap', () => {
    expect(overlaps(['profile'], new Set(['profile']))).toBe(true);
    expect(overlaps(['profile'], new Set(['workout_sets']))).toBe(false);
    expect(overlaps(undefined, new Set(['profile']))).toBe(false);
  });
});

describe('query invalidation', () => {
  it('invalidates only queries that depend on changed tables', async () => {
    const bus = new ChangeBus();
    const { client, dispose } = createAppQueryClient(bus, { gcTime: Infinity });
    await client.prefetchQuery({
      queryKey: ['profile'],
      queryFn: () => 1,
      meta: { tables: ['profile'] },
    });
    await client.prefetchQuery({
      queryKey: ['sets'],
      queryFn: () => 2,
      meta: { tables: ['workout_sets'] },
    });
    bus.emit(['profile']);
    await Promise.resolve();
    expect(client.getQueryState(['profile'])?.isInvalidated).toBe(true);
    expect(client.getQueryState(['sets'])?.isInvalidated).toBe(false);
    dispose();
    client.clear();
  });
});
