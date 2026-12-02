/**
 * Alarm-style alerts: the native NyaAlarm module where it exists (Android app builds), else
 * nothing, so callers keep their ordinary notifications (Expo Go, iOS for now, web).
 */
import { vibrationAmplitude, type AlarmSettings } from '@/core/alarm/alarmSettings';
import {
  NyaAlarm,
  type AlarmCapabilities,
  type AlarmChange,
  type AlarmPermissions,
  type AlarmSettingKind,
  type AlarmTone,
  type NyaAlarmModule,
} from '../../modules/nya-alarm';

export type { AlarmCapabilities, AlarmChange, AlarmPermissions, AlarmSettingKind, AlarmTone };

/** Test rings stop by themselves after this long. */
export const TEST_RING_SECONDS = 30;
/** A tone preview in the picker plays this long. */
export const PREVIEW_SECONDS = 8;

export type AlarmRequest = {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  title: string;
  body: string;
  /** 0 = no Snooze. */
  snoozeSeconds: number;
  /** Rings every week on these days (bit d = weekday d, 0 = Sunday) at hour:minute. */
  repeat?: { weekdays: number; hour: number; minute: number };
};

/** How the settings ring: tone, vibration and volume. */
const ringOptions = (settings: AlarmSettings) => ({
  toneUri: settings.tone?.uri ?? null,
  vibrate: settings.vibrate,
  vibrationAmplitude: vibrationAmplitude(settings.vibrationStrength),
  volumePercent: settings.volumePercent,
});

export function createAlarmService(native: NyaAlarmModule | null) {
  return {
    available: native !== null,

    capabilities(): Promise<AlarmCapabilities | null> {
      return native ? native.getCapabilitiesAsync() : Promise.resolve(null);
    },

    /** Rings now, on the alarm stream, until stop() or the timeout. */
    async ring(settings: AlarmSettings, timeoutSeconds: number): Promise<boolean> {
      if (!native) return false;
      await native.startRingingAsync({ ...ringOptions(settings), timeoutSeconds });
      return native.isRinging();
    },

    /** Plays a tone briefly at the alarm volume (no vibration), for the picker. */
    async preview(toneUri: string | null, settings: AlarmSettings): Promise<void> {
      if (!native) return;
      await native.startRingingAsync({
        ...ringOptions(settings),
        toneUri,
        vibrate: false,
        timeoutSeconds: PREVIEW_SECONDS,
      });
    },

    /** The phone's built-in alarm sounds and ringtones. */
    tones(): Promise<AlarmTone[]> {
      return native ? native.getTonesAsync() : Promise.resolve([]);
    },

    /** Stops a test or the alarm ringing now. */
    async stop(): Promise<void> {
      if (native) await native.stopRingingAsync();
    },

    async snooze(): Promise<void> {
      if (native) await native.snoozeAsync();
    },

    isRinging(): boolean {
      return native ? native.isRinging() : false;
    },

    /** Id of the scheduled alarm ringing now (null: none, or only a test). */
    ringingId(): string | null {
      return native ? native.getRingingAlarmId() : null;
    },

    /**
     * Rings at `request.at` even with the app closed and the phone locked. False when it can't
     * (no native module; notifications off, so nobody could stop it; or the phone doesn't
     * allow exact alarms): use a notification instead.
     */
    async schedule(request: AlarmRequest, settings: AlarmSettings): Promise<boolean> {
      if (!native) return false;
      if (!(await native.getPermissionsAsync()).notifications) return false;
      return native.scheduleAlarmAsync({
        id: request.id,
        triggerAtMillis: request.at,
        title: request.title,
        body: request.body,
        snoozeSeconds: request.snoozeSeconds,
        ...ringOptions(settings),
        timeoutSeconds: settings.ringMinutes * 60,
        repeatWeekdays: request.repeat?.weekdays ?? 0,
        repeatHour: request.repeat?.hour ?? 0,
        repeatMinute: request.repeat?.minute ?? 0,
      });
    },

    async cancel(id: string): Promise<void> {
      if (native) await native.cancelAlarmAsync(id);
    },

    /** When the alarm `id` will ring (null if it isn't scheduled). */
    async scheduledAt(id: string): Promise<{ at: number; snoozed: boolean } | null> {
      if (!native) return null;
      const found = (await native.getScheduledAlarmsAsync()).find((a) => a.id === id);
      return found ? { at: found.triggerAtMillis, snoozed: found.snoozed } : null;
    },

    permissions(): Promise<AlarmPermissions | null> {
      return native ? native.getPermissionsAsync() : Promise.resolve(null);
    },

    openSettings(kind: AlarmSettingKind): Promise<boolean> {
      return native ? native.openSettingsAsync(kind) : Promise.resolve(false);
    },

    /** Called whenever an alarm starts or stops ringing (ringingId null = stopped). */
    onChange(listener: (change: AlarmChange) => void): () => void {
      if (!native) return () => undefined;
      const sub = native.addListener('onAlarmChange', listener);
      return () => sub.remove();
    },
  };
}

export type AlarmService = ReturnType<typeof createAlarmService>;

export const alarm = createAlarmService(NyaAlarm);

/** The rest timer's alarm (one at a time: a new rest replaces it). */
export const REST_ALARM_ID = 'rest-timer';

/** Rest-timer "notification ids" for alarms are prefixed so cancel() knows which kind it is. */
const ALARM_PREFIX = 'alarm:';
export const alarmNotificationId = (alarmId: string) => `${ALARM_PREFIX}${alarmId}`;
export const parseAlarmNotificationId = (id: string): string | null =>
  id.startsWith(ALARM_PREFIX) ? id.slice(ALARM_PREFIX.length) : null;
