/**
 * The rest timer with "Rest timer → alarm": real repositories and rest-timer store, a stand-in
 * for the native alarm module, and recorded notifications.
 */
import { ALARM_SETTINGS_KEY, DEFAULT_ALARM_SETTINGS } from '@/core/alarm/alarmSettings';
import { createRestTimerStore } from '@/features/workout/restTimerStore';
import { REST_ALARM_ID, createAlarmService } from '@/services/alarm';
import { createFakeAlarm } from '../../../tests/helpers/fakeAlarm';
import { createTestRepos } from '../../../tests/helpers/testRepos';
import { createDeviceNotifier } from './deviceNotifier';

// The real implementations are injected below; these only keep native modules out of Node.
jest.mock('@/services/feedback', () => ({ feedback: { restComplete: jest.fn() } }));
jest.mock('@/services/restNotifications', () => ({
  scheduleRestNotification: jest.fn(),
  cancelRestNotification: jest.fn(),
}));

async function setup(options: { alarmMode: boolean; native?: boolean } = { alarmMode: true }) {
  const t = await createTestRepos();
  const fake = createFakeAlarm({ now: t.now });
  const alarm = createAlarmService(options.native === false ? null : fake.native);
  if (options.alarmMode) {
    await t.repos.kv.set(ALARM_SETTINGS_KEY, {
      ...DEFAULT_ALARM_SETTINGS,
      restTimer: true,
      volumePercent: 75,
      restSnoozeSeconds: 60,
    });
  }
  const scheduledNotifications = new Map<string, number>();
  let seq = 0;
  const notifications = {
    schedule: jest.fn(async (endsAt: number): Promise<string | null> => {
      const id = `n${++seq}`;
      scheduledNotifications.set(id, endsAt);
      return id;
    }),
    cancel: jest.fn(async (id: string) => void scheduledNotifications.delete(id)),
  };
  const chime = jest.fn(async () => undefined);
  const notifier = createDeviceNotifier(t.repos, { alarm, notifications, chime });
  const make = () => createRestTimerStore({ kv: t.repos.kv, notifier, now: t.now });
  const store = make();
  await store.getState().hydrate();
  return { t, fake, alarm, notifications, chime, store, make };
}

describe('rest timer in alarm mode', () => {
  it('schedules an alarm (not a notification) with the alarm settings', async () => {
    const s = await setup();
    await s.store.getState().start(90);
    expect(s.fake.native.scheduleAlarmAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        id: REST_ALARM_ID,
        triggerAtMillis: s.t.now() + 90_000,
        title: 'Rest is over',
        snoozeSeconds: 60,
        vibrate: true,
        volumePercent: 75,
      }),
    );
    expect(s.notifications.schedule).not.toHaveBeenCalled();

    // +15 s moves the alarm; skipping cancels it.
    await s.store.getState().add(15);
    expect(s.fake.scheduled.get(REST_ALARM_ID)?.triggerAtMillis).toBe(s.t.now() + 105_000);
    await s.store.getState().skip();
    expect(s.fake.scheduled.size).toBe(0);
  });

  it('ending in the app: the alarm rings instead of the in-app chime', async () => {
    const s = await setup();
    await s.store.getState().start(60);
    s.t.advance(60_000);
    await s.store.getState().tick();
    s.fake.fire(REST_ALARM_ID); // AlarmManager fires at the same moment
    expect(s.store.getState().state.status).toBe('idle');
    expect(s.chime).not.toHaveBeenCalled();
    expect(s.alarm.ringingId()).toBe(REST_ALARM_ID);

    // Starting the next rest (finishing the next set) silences it and schedules the next one.
    await s.store.getState().start(60);
    expect(s.alarm.ringingId()).toBeNull();
    expect(s.fake.scheduled.has(REST_ALARM_ID)).toBe(true);
  });

  it('Snooze shows as more rest (60 s here), whether the app was open or closed', async () => {
    const s = await setup();
    await s.store.getState().start(60);
    s.t.advance(61_000);
    s.fake.fire(REST_ALARM_ID);
    await s.alarm.snooze();
    // App returns to the foreground (or hears the alarm stop): the rest runs again.
    await s.store.getState().reconcile();
    const state = s.store.getState().state;
    expect(state).toMatchObject({ status: 'running', endsAt: s.t.now() + 60_000 });

    // Closed and reopened: the snoozed rest is restored, and Skip cancels the snoozed alarm.
    const reopened = s.make();
    await reopened.getState().hydrate();
    expect(reopened.getState().state).toMatchObject({ status: 'running' });
    await reopened.getState().skip();
    expect(s.fake.scheduled.size).toBe(0);
  });

  it('a rest that ended while the app was closed does not cancel its snoozed alarm', async () => {
    const s = await setup();
    await s.store.getState().start(60);
    s.t.advance(61_000);
    s.fake.fire(REST_ALARM_ID);
    await s.alarm.snooze(); // from the lock screen, app closed
    const reopened = s.make();
    await reopened.getState().hydrate();
    expect(s.fake.scheduled.has(REST_ALARM_ID)).toBe(true);
    expect(reopened.getState().state.status).toBe('running');
  });

  it('Stop leaves the rest timer idle', async () => {
    const s = await setup();
    await s.store.getState().start(60);
    s.t.advance(61_000);
    s.fake.fire(REST_ALARM_ID);
    await s.alarm.stop();
    await s.store.getState().reconcile();
    expect(s.store.getState().state.status).toBe('idle');
    expect(s.fake.scheduled.size).toBe(0);
  });

  it('falls back to a notification when the phone refuses exact alarms', async () => {
    const s = await setup();
    s.fake.state.permissions.exactAlarms = false;
    await s.store.getState().start(60);
    expect(s.notifications.schedule).toHaveBeenCalledWith(s.t.now() + 60_000, true);
    s.t.advance(60_000);
    await s.store.getState().tick();
    await new Promise((r) => setTimeout(r, 0));
    expect(s.chime).toHaveBeenCalled(); // the in-app alert, since no alarm will ring
  });
});

describe('rest timer without alarm mode', () => {
  it('uses notifications and the in-app chime, as before', async () => {
    const s = await setup({ alarmMode: false });
    await s.store.getState().start(60);
    expect(s.notifications.schedule).toHaveBeenCalled();
    expect(s.fake.native.scheduleAlarmAsync).not.toHaveBeenCalled();
    s.t.advance(60_000);
    await s.store.getState().tick();
    await new Promise((r) => setTimeout(r, 0));
    expect(s.chime).toHaveBeenCalledWith({ sound: true, haptics: true });
  });

  it('uses notifications where there is no native alarm (Expo Go, iOS, web)', async () => {
    const s = await setup({ alarmMode: true, native: false });
    await s.store.getState().start(60);
    expect(s.notifications.schedule).toHaveBeenCalled();
    expect(s.store.getState().state.status).toBe('running');
  });
});
