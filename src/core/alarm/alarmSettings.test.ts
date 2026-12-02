import { DEFAULT_ALARM_SETTINGS, parseAlarmSettings, volumeLabel } from './alarmSettings';

describe('alarm settings', () => {
  it('defaults: vibrate, leave the phone volume, rest timer stays a notification', () => {
    expect(parseAlarmSettings(undefined)).toEqual(DEFAULT_ALARM_SETTINGS);
    expect(DEFAULT_ALARM_SETTINGS).toEqual({
      vibrate: true,
      volumePercent: null,
      restTimer: false,
    });
  });

  it('settings saved by the previous version (without restTimer) still load', () => {
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 50 })).toEqual({
      vibrate: false,
      volumePercent: 50,
      restTimer: false,
    });
  });

  it('keeps valid fields and replaces invalid ones individually', () => {
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 75, restTimer: true })).toEqual({
      vibrate: false,
      volumePercent: 75,
      restTimer: true,
    });
    expect(parseAlarmSettings({ vibrate: 'yes', volumePercent: 75, restTimer: 1 })).toEqual({
      vibrate: true,
      volumePercent: 75,
      restTimer: false,
    });
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 500 })).toMatchObject({
      vibrate: false,
      volumePercent: null,
    });
    expect(parseAlarmSettings({ volumePercent: 7.5 }).volumePercent).toBeNull();
    expect(parseAlarmSettings('garbage')).toEqual(DEFAULT_ALARM_SETTINGS);
  });

  it('labels volume choices', () => {
    expect(volumeLabel(null)).toBe('Phone');
    expect(volumeLabel(100)).toBe('100%');
  });
});
