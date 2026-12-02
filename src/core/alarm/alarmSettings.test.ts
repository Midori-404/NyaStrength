import {
  DEFAULT_ALARM_SETTINGS,
  formatSeconds,
  parseAlarmSettings,
  readAlarmSettings,
  vibrationAmplitude,
  volumeLabel,
} from './alarmSettings';

describe('alarm settings', () => {
  it('defaults: vibrate, leave the phone volume, rest timer stays a notification', () => {
    expect(parseAlarmSettings(undefined)).toEqual(DEFAULT_ALARM_SETTINGS);
    expect(DEFAULT_ALARM_SETTINGS).toEqual({
      vibrate: true,
      volumePercent: null,
      vibrationStrength: 'strong',
      tone: null,
      ringMinutes: 5,
      restTimer: false,
      restSnoozeSeconds: 30,
      reminders: false,
      reminderSnoozeMinutes: 10,
    });
  });

  it('settings saved by the previous version (without restTimer) still load', () => {
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 50 })).toEqual({
      ...DEFAULT_ALARM_SETTINGS,
      vibrate: false,
      volumePercent: 50,
    });
  });

  it('keeps valid fields and replaces invalid ones individually', () => {
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 75, restTimer: true })).toEqual({
      ...DEFAULT_ALARM_SETTINGS,
      vibrate: false,
      volumePercent: 75,
      restTimer: true,
    });
    expect(parseAlarmSettings({ vibrate: 'yes', volumePercent: 75, restTimer: 1 })).toEqual({
      ...DEFAULT_ALARM_SETTINGS,
      vibrate: true,
      volumePercent: 75,
      restTimer: false,
    });
    expect(
      parseAlarmSettings({
        tone: { uri: '', title: 'x' },
        vibrationStrength: 'max',
        ringMinutes: 0,
        restSnoozeSeconds: 30.5,
        reminderSnoozeMinutes: 15,
      }),
    ).toEqual({ ...DEFAULT_ALARM_SETTINGS, reminderSnoozeMinutes: 15 });
    expect(parseAlarmSettings({ tone: { uri: 'content://t/1', title: 'Argon' } }).tone).toEqual({
      uri: 'content://t/1',
      title: 'Argon',
    });
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 500 })).toMatchObject({
      vibrate: false,
      volumePercent: null,
    });
    expect(parseAlarmSettings({ volumePercent: 7.5 }).volumePercent).toBeNull();
    expect(parseAlarmSettings('garbage')).toEqual(DEFAULT_ALARM_SETTINGS);
  });

  it('reads saved settings from storage', async () => {
    const kv = { get: async () => ({ reminders: true }) as never };
    await expect(readAlarmSettings(kv)).resolves.toMatchObject({ reminders: true, vibrate: true });
  });

  it('maps vibration strength and formats durations', () => {
    expect(['gentle', 'medium', 'strong'].map((s) => vibrationAmplitude(s as never))).toEqual([
      85, 170, 255,
    ]);
    expect([15, 30, 60, 90].map(formatSeconds)).toEqual(['15 s', '30 s', '1 min', '1:30 min']);
  });

  it('labels volume choices', () => {
    expect(volumeLabel(null)).toBe('Phone');
    expect(volumeLabel(100)).toBe('100%');
  });
});
