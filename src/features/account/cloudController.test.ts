import { createSyncEngine, OWNER_KEY } from '@/sync/engine';
import { CloudError } from '@/services/cloud/types';
import { builtinIds } from '@/lib/deterministicIds';
import { logWorkout } from '../../../tests/helpers/logWorkout';
import { createFakeCloud } from '../../../tests/helpers/fakeCloud';
import { createTestRepos } from '../../../tests/helpers/testRepos';
import { createCloudController, retryDelay } from './cloudController';

const BENCH = builtinIds.exercise('barbell-bench-press');

async function setup(opts: { online?: () => boolean } = {}) {
  const t = await createTestRepos();
  const fake = createFakeCloud();
  const engine = createSyncEngine({ gate: t.gate, bus: t.bus, now: t.now });
  let wiped = 0;
  const controller = createCloudController({
    cloud: fake.cloud,
    engine,
    data: t.repos.data,
    bus: t.bus,
    now: t.now,
    isOnline: async () => (opts.online ? opts.online() : true),
    onWiped: () => {
      wiped += 1;
    },
    changeDelayMs: 1000,
    intervalMs: 60_000,
  });
  await controller.init();
  return { ...t, fake, engine, controller, wiped: () => wiped };
}

const pushedTables = (pushes: Record<string, unknown[]>[]) =>
  [...new Set(pushes.flatMap((p) => Object.keys(p)))].sort();

afterEach(() => jest.useRealTimers());

describe('cloud controller', () => {
  it('signing in on a fresh device adopts and uploads its data', async () => {
    const s = await setup();
    await logWorkout(s, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    const id = s.fake.addAccount('me@example.com', 'password1');
    const result = await s.controller.signIn('  me@example.com ', 'password1');
    expect(result).toEqual({ conflict: false });
    await s.controller.requestSync('manual');
    expect(pushedTables(s.fake.state.pushes)).toEqual(
      expect.arrayContaining(['workout_sessions', 'workout_session_exercises', 'workout_sets']),
    );
    expect(s.controller.store.getState()).toMatchObject({
      user: { id, email: 'me@example.com' },
      status: 'idle',
      error: null,
    });
    expect(s.controller.store.getState().lastSyncAt).toBe(s.now());
    expect(await s.engine.owner()).toBe(id);
    expect(await s.engine.pendingCount()).toBe(0);
    s.controller.dispose();
  });

  it('wrong passwords are reported and nothing is uploaded', async () => {
    const s = await setup();
    s.fake.addAccount('me@example.com', 'password1');
    await expect(s.controller.signIn('me@example.com', 'nope')).rejects.toThrow(
      'Wrong email or password.',
    );
    expect(s.fake.state.pushes).toEqual([]);
    expect(s.controller.store.getState().user).toBeNull();
    s.controller.dispose();
  });

  it("another account's data is never uploaded until the user chooses", async () => {
    const s = await setup();
    await logWorkout(s, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    await s.repos.kv.set(OWNER_KEY, 'someone-else');
    s.fake.addAccount('me@example.com', 'password1');
    expect(await s.controller.signIn('me@example.com', 'password1')).toEqual({ conflict: true });
    await s.controller.requestSync('manual');
    expect(s.fake.state.pushes).toEqual([]);
    expect(s.controller.store.getState()).toMatchObject({ conflict: true, status: 'off' });

    // "Add this device's workouts to this account"
    await s.controller.resolveConflict('merge');
    expect(s.controller.store.getState().conflict).toBe(false);
    expect(pushedTables(s.fake.state.pushes)).toContain('workout_sessions');
    expect(await s.repos.history.list()).toHaveLength(1);
    s.controller.dispose();
  });

  it('"erase" removes this device’s data before downloading the account', async () => {
    const s = await setup();
    await logWorkout(s, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    await s.repos.profile.update({ unitSystem: 'lb' });
    await s.repos.kv.set(OWNER_KEY, 'someone-else');
    s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    await s.controller.resolveConflict('erase');
    expect(await s.repos.history.list()).toEqual([]);
    expect((await s.repos.records.recent()).length).toBe(0);
    expect((await s.repos.profile.get()).unitSystem).toBe('kg');
    expect(s.wiped()).toBe(1);
    // Built-in exercises survive.
    expect((await s.repos.exercises.list({ search: 'bench press' })).length).toBeGreaterThan(0);
    s.controller.dispose();
  });

  it('sign out keeps or removes local data as chosen', async () => {
    const keep = await setup();
    await logWorkout(keep, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    keep.fake.addAccount('me@example.com', 'password1');
    await keep.controller.signIn('me@example.com', 'password1');
    await keep.controller.signOut(true);
    expect(keep.controller.store.getState()).toMatchObject({ user: null, status: 'off' });
    expect(await keep.repos.history.list()).toHaveLength(1);
    keep.controller.dispose();

    const remove = await setup();
    await logWorkout(remove, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    remove.fake.addAccount('me@example.com', 'password1');
    await remove.controller.signIn('me@example.com', 'password1');
    await remove.controller.requestSync('manual'); // let the sign-in sync finish
    await logWorkout(remove, [{ exerciseId: BENCH, sets: [{ weightKg: 105, reps: 5 }] }]);
    const before = remove.fake.state.pushes.length;
    await remove.controller.signOut(false);
    // Pending changes were uploaded before the data was removed.
    expect(remove.fake.state.pushes.length).toBeGreaterThan(before);
    expect(await remove.repos.history.list()).toEqual([]);
    remove.controller.dispose();
  });

  it('offline: waits, then syncs when the connection returns', async () => {
    let online = false;
    const s = await setup({ online: () => online });
    s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    await s.controller.requestSync('manual');
    expect(s.controller.store.getState().status).toBe('offline');
    expect(s.fake.state.pulls).toBe(0);
    online = true;
    s.controller.setOnline(true);
    await s.controller.requestSync('network');
    expect(s.controller.store.getState().status).toBe('idle');
    expect(s.fake.state.pulls).toBeGreaterThan(0);
    s.controller.dispose();
  });

  it('retries failures with exponential backoff', async () => {
    expect([1, 2, 3, 4, 10].map(retryDelay)).toEqual([5000, 10000, 20000, 40000, 300000]);
    const s = await setup();
    s.fake.addAccount('me@example.com', 'password1');
    s.fake.state.failNext.push(
      new CloudError('Server error', 'unknown'),
      new Error('Server error'),
    );
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    await s.controller.signIn('me@example.com', 'password1'); // first attempt fails
    await jest.advanceTimersByTimeAsync(0);
    expect(s.controller.store.getState()).toMatchObject({ status: 'error', error: 'Server error' });
    // Automatic requests don't hammer the server while backing off.
    await s.controller.requestSync('local-change');
    expect(s.fake.state.pulls).toBe(0);
    await jest.advanceTimersByTimeAsync(5000); // second attempt fails
    expect(s.controller.store.getState().status).toBe('error');
    await jest.advanceTimersByTimeAsync(9000);
    expect(s.fake.state.pulls).toBe(0); // 10 s not yet over
    await jest.advanceTimersByTimeAsync(1000); // third attempt succeeds
    expect(s.controller.store.getState().status).toBe('idle');
    expect(s.fake.state.pulls).toBe(1);
    s.controller.dispose();
  });

  it('network errors show as offline', async () => {
    const s = await setup();
    s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    await s.controller.requestSync('manual');
    s.fake.state.failNext.push(new CloudError("Can't reach the server.", 'network', true));
    await s.repos.profile.update({ unitSystem: 'lb' });
    await s.controller.requestSync('manual');
    expect(s.controller.store.getState().status).toBe('offline');
    s.controller.dispose();
  });

  it('coalesces overlapping requests into one follow-up run', async () => {
    const s = await setup();
    s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    await s.controller.requestSync('manual');
    const before = s.fake.state.pulls;
    await Promise.all([
      s.controller.requestSync('manual'),
      s.controller.requestSync('foreground'),
      s.controller.requestSync('interval'),
      s.controller.requestSync('network'),
    ]);
    expect(s.fake.state.pulls - before).toBe(2);
    s.controller.dispose();
  });

  it('uploads local changes after a short pause', async () => {
    const s = await setup();
    s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    await s.controller.requestSync('manual');
    jest.useFakeTimers({ doNotFake: ['nextTick', 'setImmediate', 'queueMicrotask'] });
    const before = s.fake.state.pushes.length;
    await s.repos.profile.update({ unitSystem: 'lb' });
    await jest.advanceTimersByTimeAsync(500);
    expect(s.fake.state.pushes.length).toBe(before);
    await jest.advanceTimersByTimeAsync(600);
    expect(s.fake.state.pushes.length).toBe(before + 1);
    expect(s.fake.state.pushes.at(-1)).toHaveProperty('profiles');
    s.controller.dispose();
  });

  it('a session that ends elsewhere signs this device out but keeps its data', async () => {
    const s = await setup();
    await logWorkout(s, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    s.fake.expireSession();
    await Promise.resolve();
    expect(s.controller.store.getState().user).toBeNull();
    expect(await s.repos.history.list()).toHaveLength(1);
    s.controller.dispose();
  });

  it('deleting the account keeps or erases this device as chosen', async () => {
    const s = await setup();
    await logWorkout(s, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    const id = s.fake.addAccount('me@example.com', 'password1');
    await s.controller.signIn('me@example.com', 'password1');
    await s.controller.requestSync('manual');
    await s.controller.deleteAccount(false);
    expect(s.fake.state.deleted).toEqual([id]);
    expect(await s.repos.history.list()).toHaveLength(1);
    expect(await s.engine.owner()).toBeNull(); // local-only data again
    expect(await s.engine.pendingCount()).toBeGreaterThan(0);

    const e = await setup();
    await logWorkout(e, [{ exerciseId: BENCH, sets: [{ weightKg: 100, reps: 5 }] }]);
    e.fake.addAccount('me@example.com', 'password1');
    await e.controller.signIn('me@example.com', 'password1');
    await e.controller.deleteAccount(true);
    expect(await e.repos.history.list()).toEqual([]);
    s.controller.dispose();
    e.controller.dispose();
  });

  it('without a configured cloud everything is a no-op', async () => {
    const t = await createTestRepos();
    const engine = createSyncEngine({ gate: t.gate, bus: t.bus, now: t.now });
    const c = createCloudController({
      cloud: null,
      engine,
      data: t.repos.data,
      bus: t.bus,
      now: t.now,
      isOnline: async () => true,
    });
    await c.init();
    expect(c.store.getState()).toMatchObject({ configured: false, ready: true, status: 'off' });
    await c.requestSync('manual');
    await expect(c.signIn('a@b.c', 'password1')).rejects.toThrow('not set up');
    c.dispose();
  });
});
