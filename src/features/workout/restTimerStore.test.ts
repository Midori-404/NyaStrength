import { z } from 'zod';

import { REST_TIMER_KEY, createRestTimerStore, type RestNotifier } from './restTimerStore';

function setup(start = 1_000_000) {
  let now = start;
  const data = new Map<string, unknown>();
  const kv = {
    async get<T>(key: string, schema: z.ZodType<T>) {
      const parsed = schema.safeParse(data.get(key));
      return parsed.success ? parsed.data : null;
    },
    async set(key: string, value: unknown) {
      data.set(key, JSON.parse(JSON.stringify(value)));
    },
  };
  const scheduled = new Map<string, number>();
  let seq = 0;
  const notifier: RestNotifier & { alerts: number } = {
    alerts: 0,
    async schedule(endsAt) {
      const id = `n${++seq}`;
      scheduled.set(id, endsAt);
      return id;
    },
    async cancel(id) {
      scheduled.delete(id);
    },
    alertNow() {
      notifier.alerts += 1;
    },
  };
  const make = () => createRestTimerStore({ kv, notifier, now: () => now });
  return {
    store: make(),
    make,
    data,
    scheduled,
    notifier,
    advance: (ms: number) => (now += ms),
  };
}

describe('rest timer store', () => {
  it('starts, persists and schedules exactly one notification at the end time', async () => {
    const t = setup();
    await t.store.getState().start(90);
    expect(t.store.getState().state).toMatchObject({ status: 'running', endsAt: 1_090_000 });
    expect([...t.scheduled.values()]).toEqual([1_090_000]);
    expect(t.data.get(REST_TIMER_KEY)).toMatchObject({
      state: { status: 'running' },
      notificationId: 'n1',
    });
  });

  it('saves the timer before scheduling its alert (an app killed meanwhile keeps the rest)', async () => {
    const t = setup();
    let savedWhenScheduling: unknown = null;
    const schedule = t.notifier.schedule.bind(t.notifier);
    t.notifier.schedule = async (endsAt) => {
      savedWhenScheduling = t.data.get(REST_TIMER_KEY);
      return schedule(endsAt);
    };
    await t.store.getState().start(90);
    expect(savedWhenScheduling).toMatchObject({ state: { status: 'running', endsAt: 1_090_000 } });
  });

  it('reschedules when time is added and cancels on skip and pause', async () => {
    const t = setup();
    await t.store.getState().start(60);
    await t.store.getState().add(30);
    expect([...t.scheduled.values()]).toEqual([1_090_000]);
    await t.store.getState().pause();
    expect(t.scheduled.size).toBe(0);
    t.advance(500_000);
    await t.store.getState().resume();
    expect([...t.scheduled.values()]).toEqual([1_590_000]);
    await t.store.getState().skip();
    expect(t.scheduled.size).toBe(0);
    expect(t.store.getState().state).toEqual({ status: 'idle' });
  });

  it('alerts once when the timer ends in the foreground', async () => {
    const t = setup();
    await t.store.getState().start(30);
    t.advance(29_000);
    await t.store.getState().tick();
    expect(t.notifier.alerts).toBe(0);
    t.advance(1_000);
    await t.store.getState().tick();
    await t.store.getState().tick();
    expect(t.notifier.alerts).toBe(1);
    expect(t.store.getState().state.status).toBe('idle');
  });

  it('does not alert again when returning from the background after it ended', async () => {
    const t = setup();
    await t.store.getState().start(30);
    t.advance(120_000); // OS delivered the notification meanwhile
    await t.store.getState().reconcile();
    await t.store.getState().tick();
    expect(t.notifier.alerts).toBe(0);
    expect(t.store.getState().state.status).toBe('idle');
  });

  it('restores a running timer after the app is killed and restarted', async () => {
    const t = setup();
    await t.store.getState().start(120);
    t.advance(45_000);
    const restarted = t.make();
    await restarted.getState().hydrate();
    expect(restarted.getState().state).toMatchObject({ status: 'running', endsAt: 1_120_000 });
    expect(restarted.getState().hydrated).toBe(true);
  });

  it('a timer that ended while the app was closed restores as idle', async () => {
    const t = setup();
    await t.store.getState().start(60);
    t.advance(600_000);
    const restarted = t.make();
    await restarted.getState().hydrate();
    expect(restarted.getState().state.status).toBe('idle');
    expect(t.data.get(REST_TIMER_KEY)).toMatchObject({ state: { status: 'idle' } });
  });

  it('applies rapid actions in order', async () => {
    const t = setup();
    const s = t.store.getState();
    await Promise.all([s.start(60), s.add(15), s.add(15), s.add(-30)]);
    expect(t.store.getState().state).toMatchObject({ status: 'running', endsAt: 1_060_000 });
    expect(t.scheduled.size).toBe(1);
  });

  it('keeps working when notifications are unavailable', async () => {
    const t = setup();
    t.notifier.schedule = async () => {
      throw new Error('permission denied');
    };
    await t.store.getState().start(60);
    expect(t.store.getState().state.status).toBe('running');
  });
});
