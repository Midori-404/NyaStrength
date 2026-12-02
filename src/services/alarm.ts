/**
 * Alarm-style alerts: the native NyaAlarm module where it exists (Android app builds), else
 * nothing, so callers keep their ordinary notifications (Expo Go, iOS for now, web).
 */
import type { AlarmSettings } from '@/core/alarm/alarmSettings';
import { NyaAlarm, type AlarmCapabilities, type NyaAlarmModule } from '../../modules/nya-alarm';

export type { AlarmCapabilities };

/** Test rings stop by themselves after this long. */
export const TEST_RING_SECONDS = 30;

export function createAlarmService(native: NyaAlarmModule | null) {
  return {
    available: native !== null,

    capabilities(): Promise<AlarmCapabilities | null> {
      return native ? native.getCapabilitiesAsync() : Promise.resolve(null);
    },

    /** Rings now, on the alarm stream, until stop() or the timeout. */
    async ring(settings: AlarmSettings, timeoutSeconds: number): Promise<boolean> {
      if (!native) return false;
      await native.startRingingAsync({
        toneUri: null,
        vibrate: settings.vibrate,
        volumePercent: settings.volumePercent,
        timeoutSeconds,
      });
      return native.isRinging();
    },

    async stop(): Promise<void> {
      if (native) await native.stopRingingAsync();
    },

    isRinging(): boolean {
      return native ? native.isRinging() : false;
    },
  };
}

export type AlarmService = ReturnType<typeof createAlarmService>;

export const alarm = createAlarmService(NyaAlarm);
