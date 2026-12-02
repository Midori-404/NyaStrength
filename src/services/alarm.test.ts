import { DEFAULT_ALARM_SETTINGS } from '@/core/alarm/alarmSettings';
import { createFakeAlarm } from '../../tests/helpers/fakeAlarm';
import {
  PREVIEW_SECONDS,
  alarmNotificationId,
  createAlarmService,
  parseAlarmNotificationId,
} from './alarm';

describe('alarm service', () => {
  it('rings with the settings and stops', async () => {
    const fake = createFakeAlarm();
    const alarm = createAlarmService(fake.native);
    expect(alarm.available).toBe(true);
    await expect(
      alarm.ring({ ...DEFAULT_ALARM_SETTINGS, vibrate: false, volumePercent: 75 }, 30),
    ).resolves.toBe(true);
    expect(fake.native.startRingingAsync).toHaveBeenCalledWith({
      toneUri: null,
      vibrate: false,
      vibrationAmplitude: 255,
      volumePercent: 75,
      timeoutSeconds: 30,
    });
    expect(alarm.isRinging()).toBe(true);
    await alarm.stop();
    expect(alarm.isRinging()).toBe(false);
    await expect(alarm.capabilities()).resolves.toMatchObject({
      defaultToneTitle: 'Morning Glory',
    });
  });

  it('schedules an alarm with the ring settings, reports it, and cancels it', async () => {
    const fake = createFakeAlarm();
    const alarm = createAlarmService(fake.native);
    const request = { id: 'x', at: 5000, title: 'T', body: 'B', snoozeSeconds: 30 };
    const settings = {
      ...DEFAULT_ALARM_SETTINGS,
      volumePercent: 100,
      tone: { uri: 'content://tone/7', title: 'Argon' },
      vibrationStrength: 'gentle' as const,
      ringMinutes: 3,
    };
    await expect(alarm.schedule(request, settings)).resolves.toBe(true);
    expect(fake.native.scheduleAlarmAsync).toHaveBeenCalledWith({
      id: 'x',
      triggerAtMillis: 5000,
      title: 'T',
      body: 'B',
      snoozeSeconds: 30,
      toneUri: 'content://tone/7',
      vibrate: true,
      vibrationAmplitude: 85,
      volumePercent: 100,
      timeoutSeconds: 180,
      repeatWeekdays: 0,
      repeatHour: 0,
      repeatMinute: 0,
    });
    await expect(alarm.scheduledAt('x')).resolves.toEqual({ at: 5000, snoozed: false });
    await alarm.cancel('x');
    await expect(alarm.scheduledAt('x')).resolves.toBeNull();
  });

  it("won't schedule an alarm nobody could stop (notifications off)", async () => {
    const fake = createFakeAlarm();
    fake.state.permissions.notifications = false;
    const alarm = createAlarmService(fake.native);
    await expect(
      alarm.schedule(
        { id: 'x', at: 1, title: '', body: '', snoozeSeconds: 0 },
        DEFAULT_ALARM_SETTINGS,
      ),
    ).resolves.toBe(false);
    expect(fake.native.scheduleAlarmAsync).not.toHaveBeenCalled();
  });

  it('lists tones and previews one briefly, without vibration', async () => {
    const fake = createFakeAlarm();
    const alarm = createAlarmService(fake.native);
    expect((await alarm.tones()).map((t) => t.title)).toEqual(['Argon', 'Helium', 'Pixel Ring']);
    await alarm.preview('content://tone/2', { ...DEFAULT_ALARM_SETTINGS, volumePercent: 50 });
    expect(fake.native.startRingingAsync).toHaveBeenCalledWith(
      expect.objectContaining({
        toneUri: 'content://tone/2',
        vibrate: false,
        volumePercent: 50,
        timeoutSeconds: PREVIEW_SECONDS,
      }),
    );
  });

  it('reports ringing alarms through onChange until unsubscribed', async () => {
    const fake = createFakeAlarm();
    const alarm = createAlarmService(fake.native);
    const seen: (string | null)[] = [];
    const off = alarm.onChange((c) => seen.push(c.ringingId));
    await alarm.schedule(
      { id: 'x', at: 1, title: 'T', body: '', snoozeSeconds: 0 },
      DEFAULT_ALARM_SETTINGS,
    );
    fake.fire('x');
    expect(alarm.ringingId()).toBe('x');
    await alarm.stop();
    off();
    expect(fake.listenerCount()).toBe(0);
    expect(seen).toEqual(['x', null]);
  });

  it('without the native module (Expo Go, iOS, web) does nothing, safely', async () => {
    const alarm = createAlarmService(null);
    expect(alarm.available).toBe(false);
    await expect(alarm.ring(DEFAULT_ALARM_SETTINGS, 30)).resolves.toBe(false);
    await expect(
      alarm.schedule(
        { id: 'x', at: 1, title: '', body: '', snoozeSeconds: 0 },
        DEFAULT_ALARM_SETTINGS,
      ),
    ).resolves.toBe(false);
    await expect(alarm.stop()).resolves.toBeUndefined();
    await expect(alarm.snooze()).resolves.toBeUndefined();
    await expect(alarm.capabilities()).resolves.toBeNull();
    await expect(alarm.permissions()).resolves.toBeNull();
    await expect(alarm.scheduledAt('x')).resolves.toBeNull();
    await expect(alarm.openSettings('battery')).resolves.toBe(false);
    expect(alarm.isRinging()).toBe(false);
    expect(alarm.ringingId()).toBeNull();
    await expect(alarm.tones()).resolves.toEqual([]);
    await expect(alarm.preview(null, DEFAULT_ALARM_SETTINGS)).resolves.toBeUndefined();
    alarm.onChange(() => undefined)();
  });

  it('tells alarm ids from notification ids', () => {
    expect(parseAlarmNotificationId(alarmNotificationId('rest-timer'))).toBe('rest-timer');
    expect(parseAlarmNotificationId('3f2a-notification')).toBeNull();
  });
});
