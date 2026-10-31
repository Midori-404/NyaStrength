/**
 * The Supabase migration on real PostgreSQL: row-level security, idempotent push,
 * last-write-wins, tombstones, pull cursor and pagination, ownership, account deletion.
 */
import { newId } from '@/lib/ids';
import { createSyncServer, describeWithPostgres, type SyncServer } from '../helpers/pg';

jest.setTimeout(60_000);

const T0 = '2026-10-31T10:00:00.000Z';
const iso = (offsetMs: number) => new Date(Date.parse(T0) + offsetMs).toISOString();

function program(id: string, name: string, updatedAt = T0, extra: object = {}) {
  return {
    id,
    name,
    split_type: 'ppl',
    notes: null,
    sort_order: 0,
    created_at: T0,
    updated_at: updatedAt,
    deleted_at: null,
    ...extra,
  };
}

function session(id: string, name = 'Push', updatedAt = T0) {
  return {
    id,
    template_id: null,
    name,
    status: 'completed',
    started_at: T0,
    ended_at: iso(3_600_000),
    paused_at: null,
    total_paused_ms: 0,
    bodyweight_kg: null,
    total_volume_kg: 500,
    total_sets: 1,
    total_reps: 5,
    created_at: T0,
    updated_at: updatedAt,
    deleted_at: null,
  };
}

function sessionExercise(id: string, sessionId: string) {
  return {
    id,
    session_id: sessionId,
    exercise_id: newId(),
    template_exercise_id: null,
    position: 0,
    superset_group_id: null,
    rest_seconds: 120,
    skipped: false,
    started_at: null,
    completed_at: null,
    created_at: T0,
    updated_at: T0,
    deleted_at: null,
  };
}

function set(id: string, sessionExerciseId: string, weight = 100) {
  return {
    id,
    session_exercise_id: sessionExerciseId,
    position: 0,
    set_type: 'working',
    weight_kg: weight,
    reps: 5,
    duration_seconds: null,
    rir: null,
    rpe: null,
    is_completed: true,
    completed_at: T0,
    target_reps_min: null,
    target_reps_max: null,
    target_weight_kg: null,
    created_at: T0,
    updated_at: T0,
    deleted_at: null,
  };
}

describeWithPostgres('Supabase sync schema', () => {
  let server: SyncServer;
  beforeEach(async () => {
    server = await createSyncServer();
  });
  afterEach(async () => {
    await server.close();
  });

  it('isolates users with row-level security, even for the same row id', async () => {
    const alice = await server.createUser();
    const bob = await server.createUser();
    const shared = newId(); // deterministic ids (e.g. favourites) are the same for everyone
    await server.push(alice, { workout_programs: [program(shared, 'Alice PPL')] });
    await server.push(bob, { workout_programs: [program(shared, 'Bob PPL')] });

    const seen = (uid: string) =>
      server.as(uid, async (q) => (await q('select name from public.workout_programs')).rows);
    expect(await seen(alice)).toEqual([{ name: 'Alice PPL' }]);
    expect(await seen(bob)).toEqual([{ name: 'Bob PPL' }]);
    expect((await server.pull(bob, 0)).rows.map((r) => r.row.name)).toEqual(['Bob PPL']);

    // Direct writes into someone else's rows are rejected or invisible.
    await expect(
      server.as(bob, (q) =>
        q(
          `insert into public.workout_programs (user_id, id, name, created_at, updated_at)
           values ($1, $2, 'x', now(), now())`,
          [alice, newId()],
        ),
      ),
    ).rejects.toThrow(/row-level security/);
    const updated = await server.as(bob, (q) =>
      q(`update public.workout_programs set name = 'hacked' where user_id = $1`, [alice]),
    );
    expect(updated.rowCount).toBe(0);
    expect(await seen(alice)).toEqual([{ name: 'Alice PPL' }]);
  });

  it('rejects anonymous callers', async () => {
    await expect(server.as(null, (q) => q(`select public.sync_push('{}'::jsonb)`))).rejects.toThrow(
      /permission denied|Not signed in/,
    );
    await expect(
      server.as(null, (q) => q('select * from public.workout_sessions')),
    ).resolves.toBeTruthy(); // RLS: sees nothing
    const rows = await server.as(null, (q) => q('select * from public.workout_sessions'));
    expect(rows.rowCount).toBe(0);
  });

  it('push is idempotent: re-sending a batch creates no duplicates', async () => {
    const uid = await server.createUser();
    const s = newId();
    const se = newId();
    const batch = {
      workout_sessions: [session(s)],
      workout_session_exercises: [sessionExercise(se, s)],
      workout_sets: [set(newId(), se)],
    };
    expect(await server.push(uid, batch)).toEqual({ received: 3, applied: 3, rejected: 0 });
    await server.push(uid, batch);
    await server.push(uid, batch);
    const count = await server.admin.query('select count(*)::int n from public.workout_sets');
    expect(count.rows[0].n).toBe(1);
  });

  it('accepts children before parents in one batch (deferred foreign keys)', async () => {
    const uid = await server.createUser();
    const s = newId();
    const se = newId();
    const reversed = {
      workout_sets: [set(newId(), se)],
      workout_session_exercises: [sessionExercise(se, s)],
      workout_sessions: [session(s)],
    };
    await expect(server.push(uid, reversed)).resolves.toMatchObject({ applied: 3 });
  });

  it('rejects orphans and rows pointing at another user’s parent', async () => {
    const alice = await server.createUser();
    const bob = await server.createUser();
    const aliceSession = newId();
    await server.push(alice, { workout_sessions: [session(aliceSession)] });
    await expect(
      server.push(bob, { workout_session_exercises: [sessionExercise(newId(), aliceSession)] }),
    ).rejects.toThrow(/foreign key/);
    await expect(
      server.push(bob, { workout_session_exercises: [sessionExercise(newId(), newId())] }),
    ).rejects.toThrow(/foreign key/);
    // The failed batch left nothing behind.
    const n = await server.admin.query(
      'select count(*)::int n from public.workout_session_exercises',
    );
    expect(n.rows[0].n).toBe(0);
  });

  it('enforces the same value checks as the app', async () => {
    const uid = await server.createUser();
    const s = newId();
    const se = newId();
    await server.push(uid, {
      workout_sessions: [session(s)],
      workout_session_exercises: [sessionExercise(se, s)],
    });
    await expect(server.push(uid, { workout_sets: [set(newId(), se, 2500)] })).rejects.toThrow(
      /check constraint/,
    );
    await expect(
      server.push(uid, { workout_sets: [{ ...set(newId(), se), rpe: 7.3 }] }),
    ).rejects.toThrow(/check constraint/);
  });

  it('last write wins on updated_at; older writes are ignored; ties go to the later write', async () => {
    const uid = await server.createUser();
    const id = newId();
    await server.push(uid, { workout_programs: [program(id, 'v2', iso(2000))] });
    // An older edit arriving late does not overwrite.
    const before = (await server.pull(uid, 0)).cursor;
    const stale = await server.push(uid, { workout_programs: [program(id, 'v1', iso(1000))] });
    expect(stale).toMatchObject({ applied: 0, rejected: 1 });
    // The winner gets a new revision so the sender downloads it again.
    const again = await server.pull(uid, before);
    expect(again.rows.map((r) => r.row.name)).toEqual(['v2']);
    // A newer edit does.
    await server.push(uid, { workout_programs: [program(id, 'v3', iso(3000))] });
    // Same timestamp: the later arrival wins.
    await server.push(uid, { workout_programs: [program(id, 'v3-tie', iso(3000))] });
    const r = await server.admin.query('select name from public.workout_programs');
    expect(r.rows).toEqual([{ name: 'v3-tie' }]);
  });

  it('tombstones propagate through pull', async () => {
    const uid = await server.createUser();
    const id = newId();
    await server.push(uid, { workout_programs: [program(id, 'PPL')] });
    const first = await server.pull(uid, 0);
    await server.push(uid, {
      workout_programs: [program(id, 'PPL', iso(1000), { deleted_at: iso(1000) })],
    });
    const next = await server.pull(uid, first.cursor);
    expect(next.rows).toHaveLength(1);
    expect(next.rows[0]!.row.deleted_at).toBeTruthy();
    expect(Date.parse(String(next.rows[0]!.row.deleted_at))).toBe(Date.parse(iso(1000)));
  });

  it('pull pages in revision order with a cursor and never repeats or skips rows', async () => {
    const uid = await server.createUser();
    const ids = Array.from({ length: 25 }, () => newId());
    // Three separate pushes interleaved with another user's writes.
    const other = await server.createUser();
    await server.push(uid, { workout_programs: ids.slice(0, 10).map((id) => program(id, id)) });
    await server.push(other, { workout_programs: [program(newId(), 'other')] });
    await server.push(uid, { workout_programs: ids.slice(10).map((id) => program(id, id)) });

    const seen: string[] = [];
    let cursor = 0;
    let pages = 0;
    for (;;) {
      const page = await server.pull(uid, cursor, 7);
      pages += 1;
      seen.push(...page.rows.map((r) => String(r.row.id)));
      expect(page.cursor).toBeGreaterThanOrEqual(cursor);
      cursor = page.cursor;
      if (!page.has_more) break;
    }
    expect(pages).toBe(4); // 7 + 7 + 7 + 4
    expect(seen).toEqual(ids);
    expect((await server.pull(uid, cursor)).rows).toEqual([]);
    // Rows come back without user_id and with server_rev.
    const one = (await server.pull(uid, 0, 1)).rows[0]!;
    expect(one.table).toBe('workout_programs');
    expect(one.row).not.toHaveProperty('user_id');
    expect(typeof one.row.server_rev).toBe('number');
  });

  it("a user's concurrent pushes are serialised, so revisions follow commit order", async () => {
    const uid = await server.createUser();
    const c1 = await server.connect();
    const c2 = await server.connect();
    const a = newId();
    const b = newId();
    // c1 pushes and holds its transaction open; c2's push must wait for it.
    await c1.query('begin');
    await c1.query('set local role authenticated');
    await c1.query(`select set_config('request.jwt.claims', $1, true)`, [
      JSON.stringify({ sub: uid }),
    ]);
    await c1.query('select public.sync_push($1::jsonb)', [
      JSON.stringify({ workout_programs: [program(a, 'first')] }),
    ]);
    let secondDone = false;
    const second = server
      .asOn(c2, uid, (q) =>
        q('select public.sync_push($1::jsonb)', [
          JSON.stringify({ workout_programs: [program(b, 'second')] }),
        ]),
      )
      .then(() => {
        secondDone = true;
      });
    await new Promise((r) => setTimeout(r, 300));
    expect(secondDone).toBe(false); // blocked by the per-user lock
    // Meanwhile a pull sees neither uncommitted row.
    expect((await server.pull(uid, 0)).rows).toEqual([]);
    await c1.query('commit');
    await second;
    const page = await server.pull(uid, 0);
    expect(page.rows.map((r) => r.row.name)).toEqual(['first', 'second']);
  });

  it('keeps one profile per user', async () => {
    const uid = await server.createUser();
    const profile = {
      id: uid,
      display_name: null,
      unit_system: 'kg',
      height_cm: null,
      birth_year: null,
      default_rest_seconds: 120,
      e1rm_formula: 'epley',
      suggestions_enabled: true,
      week_starts_on: 1,
      equipment: { owned: [] },
      training_prefs: {},
      created_at: T0,
      updated_at: T0,
      deleted_at: null,
    };
    await server.push(uid, { profiles: [profile] });
    await expect(server.push(uid, { profiles: [{ ...profile, id: newId() }] })).rejects.toThrow(
      /profiles_id_is_user/,
    );
  });

  it('deleting the account removes all of its data and nobody else’s', async () => {
    const alice = await server.createUser();
    const bob = await server.createUser();
    const s = newId();
    await server.push(alice, {
      workout_sessions: [session(s)],
      workout_session_exercises: [sessionExercise(newId(), s)],
    });
    await server.push(bob, { workout_programs: [program(newId(), 'Bob')] });
    await server.as(alice, (q) => q('select public.delete_my_account()'));
    const users = await server.admin.query('select id from auth.users');
    expect(users.rows.map((r) => r.id)).toEqual([bob]);
    const left = await server.admin.query(
      `select (select count(*) from public.workout_sessions)::int s,
              (select count(*) from public.workout_session_exercises)::int se,
              (select count(*) from public.workout_programs)::int p`,
    );
    expect(left.rows[0]).toEqual({ s: 0, se: 0, p: 1 });
    await expect(server.as(null, (q) => q('select public.delete_my_account()'))).rejects.toThrow(
      /permission denied|Not signed in/,
    );
  });

  it('caps batch sizes', async () => {
    const uid = await server.createUser();
    const rows = Array.from({ length: 1001 }, () => program(newId(), 'x'));
    await expect(server.push(uid, { workout_programs: rows })).rejects.toThrow(/max 1000/);
  });
});
