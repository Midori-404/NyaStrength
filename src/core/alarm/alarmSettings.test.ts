import { DEFAULT_ALARM_SETTINGS, parseAlarmSettings, volumeLabel } from './alarmSettings';

describe('alarm settings', () => {
  it('defaults: vibrate, leave the phone volume', () => {
    expect(parseAlarmSettings(undefined)).toEqual(DEFAULT_ALARM_SETTINGS);
    expect(DEFAULT_ALARM_SETTINGS).toEqual({ vibrate: true, volumePercent: null });
  });

  it('keeps valid fields and replaces invalid ones individually', () => {
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 75 })).toEqual({
      vibrate: false,
      volumePercent: 75,
    });
    expect(parseAlarmSettings({ vibrate: 'yes', volumePercent: 75 })).toEqual({
      vibrate: true,
      volumePercent: 75,
    });
    expect(parseAlarmSettings({ vibrate: false, volumePercent: 500 })).toEqual({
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
