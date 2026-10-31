/**
 * Two devices (two SQLite databases) syncing through the real Supabase schema on PostgreSQL.
 */
import { getTableColumns, sql } from 'drizzle-orm';

import { builtinIds } from '@/lib/deterministicIds';
import { BODY_WEIGHT_TYPE_ID } from '@/db/seed/builtins';
import { OwnerMismatchError, createSyncEngine, type SyncRemote } from '@/sync/engine';
import { SYNC_TABLES, isTimeColumn, wireColumns } from '@/sync/tables';
import type { SQLiteColumn } from 'drizzle-orm/sqlite-core';
import { logWorkout } from '../helpers/logWorkout';
import { createSyncServer, describeWithPostgres, type SyncServer } from '../helpers/pg';
import { createTestRepos } from '../helpers/testRepos';

jest.setTimeout(60_000);

const BENCH = builtinIds.exercise('barbell-bench-press');
const SQUAT = builtinIds.exercise('barbell-back-squat');

type Device = Awaited<ReturnType<typeof makeDevice>>;

async function makeDevice(server: SyncServer, start?: number) {
  const t = await createTestRepos(start);
  const engine = createSyncEngine({ gate: t.gate, bus: t.bus, now: t.now, pageSize: 1000 });
  return {
    ...t,
    engine,
    remoteFor(userId: string, opts: { pageSize?: number } = {}): SyncRemote {
      return {
        push: async (changes) => {
          await server.push(userId, changes);
        },
        pull: async (since, limit) => {
          const page = await server.pull(userId, since, opts.pageSize ?? limit);
          return { rows: page.rows, cursor: Number(page.cursor), hasMore: page.has_more };
        },
      };
    },
    sync(userId: string, opts?: { pageSize?: number }) {
      return engine.sync(this.remoteFor(userId, opts), userId);
    },
    dirtyCount() {
      return engine.pendingCount();
    },
  };
}

const historyOf = async (d: Device) =>
  (await d.repos.history.list()).map((h) => ({
    name: h.name,
    volume: h.totalVolumeKg,
    sets: h.totalSets,
    exercises: h.exerciseNames,
    records: h.recordCount,
  }));

const custom = {
  name: 'Landmine Press',
  primaryMuscle: 'shoulders' as const,
  secondaryMuscles: [],
  equipment: 'barbell' as const,
  category: 'compound' as const,
  movementPattern: 'vertical_push' as const,
  loadType: 'weight_reps' as const,
  instructions: [],
  isUnilateral: false,
};

describeWithPostgres('sync engine (two devices, real Postgres)', () => {
  let server: SyncServer;
  let user: string;
  beforeEach(async () => {
    server = await createSyncServer();
    user = await server.createUser();
  });
  afterEach(async () => {
    await server.close();
  });

  it('the local schema and the Supabase schema have the same synced columns and types', async () => {
    for (const spec of SYNC_TABLES) {
      const r = await server.admin.query(
        `select column_name, data_type from information_schema.columns
          where table_schema = 'public' and table_name = $1
            and column_name not in ('user_id', 'server_rev')`,
        [spec.remote],
      );
      const remote = new Map(r.rows.map((c) => [c.column_name as string, c.data_type as string]));
      expect({ table: spec.remote, columns: [...remote.keys()].sort() }).toEqual({
        table: spec.remote,
        columns: wireColumns(spec).sort(),
      });
      const local = Object.values(getTableColumns(spec.table) as Record<string, SQLiteColumn>);
      for (const c of local) {
        if (!remote.has(c.name)) continue;
        const type = remote.get(c.name);
        if (isTimeColumn(c)) expect(`${c.name}:${type}`).toBe(`${c.name}:timestamp with time zone`);
        else if (c.columnType === 'SQLiteBoolean')
          expect(`${c.name}:${type}`).toBe(`${c.name}:boolean`);
        else if (c.columnType === 'SQLiteTextJson')
          expect(`${c.name}:${type}`).toBe(`${c.name}:jsonb`);
      }
    }
  });

  it('a second device receives everything and rebuilds records and totals', async () => {
    const a = await makeDevice(server);
    const landmine = await a.repos.exercises.create(custom);
    await a.repos.exercises.setFavorite(BENCH, true);
    await a.repos.body.addEntry(BODY_WEIGHT_TYPE_ID, 82.5);
    const program = await a.repos.routines.createProgram({ name: 'PPL', splitType: 'ppl' });
    expect(program).toBeTruthy();
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }], {
      name: 'Push A',
    });
    await logWorkout(
      a,
      [
        {
          exerciseId: BENCH,
          sets: [
            { weightKg: 105, reps: 5 },
            { weightKg: 60, reps: 10, warmup: true },
          ],
        },
        { exerciseId: landmine, sets: [{ weightKg: 40, reps: 10 }] },
      ],
      { name: 'Push B' },
    );
    const first = await a.sync(user);
    expect(first.pushed).toBeGreaterThan(10);
    expect(await a.dirtyCount()).toBe(0);

    const b = await makeDevice(server);
    const got = await b.sync(user);
    // B's only upload is its never-edited profile, which can't win against the account's.
    expect(got.pushed).toBe(1);
    expect(await historyOf(b)).toEqual(await historyOf(a));
    // Personal records were rebuilt locally from the synced sets (not downloaded).
    expect(
      (await b.repos.records.recent()).map((r) => [r.exerciseName, r.recordType, r.value]),
    ).toEqual((await a.repos.records.recent()).map((r) => [r.exerciseName, r.recordType, r.value]));
    expect((await b.repos.records.badges()).map((x) => x.key).sort()).toEqual(
      (await a.repos.records.badges()).map((x) => x.key).sort(),
    );
    expect((await b.repos.exercises.list({ customOnly: true })).map((e) => e.name)).toEqual([
      'Landmine Press',
    ]);
    expect((await b.repos.exercises.list({ favoritesOnly: true })).map((e) => e.id)).toEqual([
      BENCH,
    ]);
    expect((await b.repos.routines.listPrograms()).map((p) => p.name)).toEqual(['PPL']);
    const weight = (await b.repos.body.listTypes()).find((x) => x.id === BODY_WEIGHT_TYPE_ID);
    expect(weight?.latest?.value).toBe(82.5);
    // Applying the download left nothing to upload, and a further sync is a no-op.
    expect(await b.dirtyCount()).toBe(0);
    expect(await b.sync(user)).toEqual({ pushed: 0, pulled: 0, applied: 0 });
  });

  it('edits and deletions travel both ways and update totals and records', async () => {
    const a = await makeDevice(server);
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }], {
      name: 'One',
    });
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 102.5, reps: 5 }] }], {
      name: 'Two',
    });
    await logWorkout(a, [{ exerciseId: SQUAT, sets: [{ weightKg: 140, reps: 3 }] }], {
      name: 'Legs',
    });
    await a.sync(user);
    const b = await makeDevice(server, a.now()); // clocks roughly agree, as on real devices
    await b.sync(user);

    // B corrects workout "Two" to 95 kg: it is no longer a record on either device.
    const two = (await b.repos.history.list()).find((h) => h.name === 'Two')!;
    expect(two.recordCount).toBeGreaterThan(0);
    const detail = (await b.repos.sessions.summary(two.id))!;
    await b.repos.history.updateSet(detail.exercises[0]!.sets[0]!.id, { weightKg: 95 });
    // B deletes "Legs".
    const legs = (await b.repos.history.list()).find((h) => h.name === 'Legs')!;
    await b.repos.history.deleteWorkout(legs.id);
    await b.sync(user);
    await a.sync(user);

    const onA = await historyOf(a);
    expect(onA.map((h) => h.name)).toEqual(['Two', 'One']);
    expect(onA[0]).toMatchObject({ volume: 475, records: 0 });
    expect(await historyOf(a)).toEqual(await historyOf(b));
    expect(await a.dirtyCount()).toBe(0);
    expect(await b.dirtyCount()).toBe(0);
  });

  it('conflicting edits: the later edit wins on every device', async () => {
    const a = await makeDevice(server);
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }], { name: 'W' });
    await a.sync(user);
    const b = await makeDevice(server, a.now());
    await b.sync(user);
    const setId = async (d: Device) => {
      const w = (await d.repos.history.list())[0]!;
      return (await d.repos.sessions.summary(w.id))!.exercises[0]!.sets[0]!.id;
    };

    // Both edit offline; B's edit happens later.
    a.advance(60_000);
    await a.repos.history.updateSet(await setId(a), { reps: 6 });
    b.advance(120_000);
    await b.repos.history.updateSet(await setId(b), { reps: 7 });

    await b.sync(user); // later edit reaches the server first
    await a.sync(user); // A's older edit is rejected by the server; A takes B's
    await b.sync(user);
    for (const d of [a, b]) {
      const w = (await d.repos.history.list())[0]!;
      expect(w.totalReps).toBe(7);
    }
    expect(await a.dirtyCount()).toBe(0);
  });

  it('an edit made while an upload is in flight is not lost', async () => {
    const a = await makeDevice(server);
    const program = await a.repos.routines.createProgram({ name: 'Before', splitType: 'custom' });
    let edited = false;
    const pushes: Record<string, unknown[]>[] = [];
    const remote = a.remoteFor(user);
    const racing: SyncRemote = {
      ...remote,
      push: async (changes) => {
        pushes.push(changes);
        await remote.push(changes);
        if (!edited) {
          edited = true;
          a.advance(1000);
          await a.repos.routines.updateProgram(program, { name: 'During', splitType: 'custom' });
        }
      },
    };
    await a.engine.sync(racing, user);
    // The rename happened after its batch was read, so that row was NOT marked clean and a
    // second round in the same run uploaded the new version.
    expect(pushes).toHaveLength(2);
    expect(pushes[1]).toEqual({
      workout_programs: [expect.objectContaining({ name: 'During' })],
    });
    expect(await a.dirtyCount()).toBe(0);
    const r = await server.admin.query('select name from public.workout_programs');
    expect(r.rows).toEqual([{ name: 'During' }]);
  });

  it('a device whose clock is behind converges to the server copy instead of diverging', async () => {
    const a = await makeDevice(server);
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }], { name: 'W' });
    await a.sync(user);
    // B's clock is three days behind A's, so its edit is "older" than A's rows.
    const b = await makeDevice(server, a.now() - 3 * 86_400_000);
    await b.sync(user);
    const w = (await b.repos.history.list())[0]!;
    await b.repos.history.deleteWorkout(w.id);
    expect(await b.repos.history.list()).toHaveLength(0);
    await b.sync(user);
    // The server kept A's newer copy and B took it back: both devices agree.
    expect(await historyOf(b)).toEqual(await historyOf(a));
    expect(await historyOf(b)).toHaveLength(1);
    expect(await b.dirtyCount()).toBe(0);
  });

  it('a device with untouched settings does not overwrite the account settings', async () => {
    const a = await makeDevice(server);
    a.advance(1000);
    await a.repos.profile.update({ unitSystem: 'lb' });
    await a.sync(user);
    // B was installed later than A's change, but never changed its settings.
    const b = await makeDevice(server, a.now() + 86_400_000);
    await b.sync(user);
    expect((await b.repos.profile.get()).unitSystem).toBe('lb');
    const r = await server.admin.query('select unit_system from public.profiles');
    expect(r.rows).toEqual([{ unit_system: 'lb' }]);
  });

  it('refuses to upload one account’s data into another account', async () => {
    const other = await server.createUser();
    const a = await makeDevice(server);
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    await a.sync(user);
    await expect(a.sync(other)).rejects.toBeInstanceOf(OwnerMismatchError);
    const theirs = await server.admin.query(
      'select count(*)::int n from public.workout_sessions where user_id = $1',
      [other],
    );
    expect(theirs.rows[0].n).toBe(0);
    // After an explicit "keep my data on this device" sign-out, the data can be adopted.
    await a.engine.unlink();
    expect(await a.engine.owner()).toBeNull();
    await a.sync(other);
    const adopted = await server.admin.query(
      'select count(*)::int n from public.workout_sessions where user_id = $1',
      [other],
    );
    expect(adopted.rows[0].n).toBe(1);
  });

  it('applies pages where a parent arrives after its children', async () => {
    const a = await makeDevice(server);
    await logWorkout(
      a,
      [
        {
          exerciseId: BENCH,
          sets: [
            { weightKg: 100, reps: 5 },
            { weightKg: 100, reps: 5 },
          ],
        },
      ],
      {
        name: 'Original',
      },
    );
    await a.sync(user);
    // Renaming gives the session a higher revision than its sets.
    const w = (await a.repos.history.list())[0]!;
    a.advance(1000);
    await a.repos.history.updateTimes(w.id, w.startedAt, w.startedAt + 1_800_000);
    await a.sync(user);

    const b = await makeDevice(server);
    const result = await b.sync(user, { pageSize: 2 });
    expect(result.pulled).toBeGreaterThan(2);
    expect(await historyOf(b)).toEqual(await historyOf(a));
  });

  it('records failures, keeps local changes, and recovers on the next run', async () => {
    const a = await makeDevice(server);
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    const failing: SyncRemote = {
      push: async () => {
        throw new Error('Network request failed');
      },
      pull: async () => ({ rows: [], cursor: 0, hasMore: false }),
    };
    await expect(a.engine.sync(failing, user)).rejects.toThrow('Network request failed');
    const meta = a.sqlite.prepare('select state, last_error from sync_metadata').get();
    expect(meta).toEqual({ state: 'failed', last_error: 'Network request failed' });
    expect(await a.dirtyCount()).toBeGreaterThan(0);

    await a.sync(user);
    expect(await a.dirtyCount()).toBe(0);
    const ok = a.sqlite.prepare('select state, last_error from sync_metadata').get();
    expect(ok).toEqual({ state: 'idle', last_error: null });
  });

  it('timestamps survive the round trip to the millisecond', async () => {
    const a = await makeDevice(server, Date.UTC(2026, 9, 31, 12, 0, 0, 123));
    await logWorkout(a, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    await a.sync(user);
    const b = await makeDevice(server);
    await b.sync(user);
    const q = 'select id, started_at, ended_at, created_at, updated_at from workout_sessions';
    expect(b.sqlite.prepare(q).all()).toEqual(a.sqlite.prepare(q).all());
    const setsQ = 'select id, completed_at, weight_kg, reps from workout_sets order by id';
    expect(b.sqlite.prepare(setsQ).all()).toEqual(a.sqlite.prepare(setsQ).all());
    // Nothing references the unused helper import.
    expect(sql).toBeDefined();
  });
});
