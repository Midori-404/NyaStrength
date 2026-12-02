import type { NyaAlarmModule } from '../../modules/nya-alarm';
import { createAlarmService } from './alarm';

function fakeNative() {
  let ringing = false;
  const native: NyaAlarmModule = {
    getCapabilitiesAsync: jest.fn(async () => ({
      hasVibrator: true,
      hasAmplitudeControl: true,
      alarmVolume: 5,
      alarmVolumeMax: 7,
      defaultToneTitle: 'Morning Glory',
      isRinging: ringing,
    })),
    startRingingAsync: jest.fn(async () => {
      ringing = true;
    }),
    stopRingingAsync: jest.fn(async () => {
      ringing = false;
    }),
    isRinging: () => ringing,
  };
  return native;
}

describe('alarm service', () => {
  it('rings with the settings and stops', async () => {
    const native = fakeNative();
    const alarm = createAlarmService(native);
    expect(alarm.available).toBe(true);
    await expect(alarm.ring({ vibrate: false, volumePercent: 75 }, 30)).resolves.toBe(true);
    expect(native.startRingingAsync).toHaveBeenCalledWith({
      toneUri: null,
      vibrate: false,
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

  it('without the native module (Expo Go, iOS, web) does nothing, safely', async () => {
    const alarm = createAlarmService(null);
    expect(alarm.available).toBe(false);
    await expect(alarm.ring({ vibrate: true, volumePercent: null }, 30)).resolves.toBe(false);
    await expect(alarm.stop()).resolves.toBeUndefined();
    await expect(alarm.capabilities()).resolves.toBeNull();
    expect(alarm.isRinging()).toBe(false);
  });
});
