/**
 * Workout reminders as weekly alarms: the real reminder service and database, a stand-in for
 * the native alarm and a recording notification scheduler.
 */
import {
  ALARM_SETTINGS_KEY,
  DEFAULT_ALARM_SETTINGS,
  readAlarmSettings,
} from '@/core/alarm/alarmSettings';
import { createAlarmService } from '@/services/alarm';
import { createFakeAlarm } from '../../../tests/helpers/fakeAlarm';
import { createRecordingScheduler } from '../../../tests/helpers/recordingScheduler';
import { createTestRepos } from '../../../tests/helpers/testRepos';
import { createAlarmReminderScheduler } from './alarmReminderScheduler';
import { createReminderService } from './reminderService';

const MON_WED_FRI = (1 << 1) | (1 << 3) | (1 << 5);
const local = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

async function setup(options: { alarmMode?: boolean; native?: boolean } = {}) {
  // Saturday 31 Oct 2026, noon local time.
  const t = await createTestRepos(local(2026, 10, 31, 12));
  const fake = createFakeAlarm({ now: t.now });
  const alarm = createAlarmService(options.native === false ? null : fake.native);
  const notifications = createRecordingScheduler();
  const askNotifications = jest.fn(async () => true);
  if (options.alarmMode ?? true) {
    await t.repos.kv.set(ALARM_SETTINGS_KEY, {
      ...DEFAULT_ALARM_SETTINGS,
      reminders: true,
      reminderSnoozeMinutes: 15,
    });
  }
  const scheduler = createAlarmReminderScheduler({
    notifications: notifications.scheduler,
    alarm,
    readSettings: () => readAlarmSettings(t.repos.kv),
    askNotifications,
    now: t.now,
  });
  const service = createReminderService(t.repos, scheduler);
  const input = { weekdays: MON_WED_FRI, hour: 18, minute: 30, templateId: null, enabled: true };
  return { t, fake, notifications, askNotifications, service, input };
}

describe('workout reminders as alarms', () => {
  it('one weekly alarm per reminder, at the next chosen day, with the reminder snooze', async () => {
    const s = await setup();
    const { id, notificationsAllowed } = await s.service.save(s.input);
    expect(notificationsAllowed).toBe(true);
    expect(s.askNotifications).toHaveBeenCalled();
    expect(s.notifications.scheduled.size).toBe(0);
    const [alarm] = [...s.fake.scheduled.values()];
    expect(alarm).toMatchObject({
      triggerAtMillis: local(2026, 11, 2, 18, 30), // Monday
      title: 'Time to train',
      snoozeSeconds: 15 * 60,
      repeatWeekdays: MON_WED_FRI,
      repeatHour: 18,
      repeatMinute: 30,
    });
    expect((await s.t.repos.reminders.get(id)).notificationIds).toEqual([`alarm:${alarm!.id}`]);
  });

  it('rings, moves on to the next day by itself, and Snooze is separate', async () => {
    const s = await setup();
    await s.service.save(s.input);
    const [alarm] = [...s.fake.scheduled.values()];
    s.t.advance(local(2026, 11, 2, 18, 30) - s.t.now());
    s.fake.fire(alarm!.id);
    // Next: Wednesday, set by the phone without the app.
    expect(s.fake.scheduled.get(alarm!.id)?.triggerAtMillis).toBe(local(2026, 11, 4, 18, 30));
    await s.fake.native.snoozeAsync();
    expect(s.fake.scheduled.get(`${alarm!.id}:snooze`)?.triggerAtMillis).toBe(
      local(2026, 11, 2, 18, 45),
    );
    expect(s.fake.scheduled.get(alarm!.id)?.triggerAtMillis).toBe(local(2026, 11, 4, 18, 30));
  });

  it('turning a reminder off or deleting it cancels the alarm and its snooze', async () => {
    const s = await setup();
    const { id } = await s.service.save(s.input);
    const [alarm] = [...s.fake.scheduled.values()];
    s.fake.fire(alarm!.id);
    await s.fake.native.snoozeAsync();
    expect(s.fake.scheduled.size).toBe(2);
    await s.service.setEnabled(id, false);
    expect(s.fake.scheduled.size).toBe(0);
    await s.service.setEnabled(id, true);
    expect(s.fake.scheduled.size).toBe(1);
    await s.service.remove(id);
    expect(s.fake.scheduled.size).toBe(0);
  });

  it('switching the alarm mode off moves reminders back to notifications', async () => {
    const s = await setup();
    await s.service.save(s.input);
    await s.t.repos.kv.set(ALARM_SETTINGS_KEY, DEFAULT_ALARM_SETTINGS);
    await s.service.rescheduleAll();
    expect(s.fake.scheduled.size).toBe(0);
    expect(s.notifications.scheduled.size).toBe(3); // Mon, Wed, Fri
  });

  it('uses notifications when the phone refuses the alarm, or has none', async () => {
    const refused = await setup();
    refused.fake.state.permissions.exactAlarms = false;
    await refused.service.save(refused.input);
    expect(refused.notifications.scheduled.size).toBe(3);

    const none = await setup({ native: false });
    await none.service.save(none.input);
    expect(none.notifications.scheduled.size).toBe(3);
  });

  it('with the alarm mode off, reminders are notifications as before', async () => {
    const s = await setup({ alarmMode: false });
    await s.service.save(s.input);
    expect(s.fake.native.scheduleAlarmAsync).not.toHaveBeenCalled();
    expect(s.notifications.scheduled.size).toBe(3);
  });
});
