/**
 * Alarm-style alerts: the native NyaAlarm module where it exists (Android app builds), else
 * nothing, so callers keep their ordinary notifications (Expo Go, iOS for now, web).
 */
import type { AlarmSettings } from '@/core/alarm/alarmSettings';
import {
  NyaAlarm,
  type AlarmCapabilities,
  type AlarmChange,
  type AlarmPermissions,
  type AlarmSettingKind,
  type NyaAlarmModule,
} from '../../modules/nya-alarm';

export type { AlarmCapabilities, AlarmChange, AlarmPermissions, AlarmSettingKind };

/** Test rings stop by themselves after this long. */
export const TEST_RING_SECONDS = 30;
/** A scheduled alarm nobody stops rings this long, then becomes a "missed" notification. */
export const ALARM_TIMEOUT_SECONDS = 5 * 60;

export type AlarmRequest = {
  id: string;
  /** Epoch milliseconds. */
  at: number;
  title: string;
  body: string;
  /** 0 = no Snooze. */
  snoozeSeconds: number;
};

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
     * (no native module, or the phone doesn't allow exact alarms): use a notification instead.
     */
    async schedule(
      request: AlarmRequest,
      settings: AlarmSettings,
      timeoutSeconds = ALARM_TIMEOUT_SECONDS,
    ): Promise<boolean> {
      if (!native) return false;
      return native.scheduleAlarmAsync({
        id: request.id,
        triggerAtMillis: request.at,
        title: request.title,
        body: request.body,
        snoozeSeconds: request.snoozeSeconds,
        toneUri: null,
        vibrate: settings.vibrate,
        volumePercent: settings.volumePercent,
        timeoutSeconds,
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
/** Snooze on the rest alarm = 30 more seconds of rest. */
export const REST_SNOOZE_SECONDS = 30;

/** Rest-timer "notification ids" for alarms are prefixed so cancel() knows which kind it is. */
const ALARM_PREFIX = 'alarm:';
export const alarmNotificationId = (alarmId: string) => `${ALARM_PREFIX}${alarmId}`;
export const parseAlarmNotificationId = (id: string): string | null =>
  id.startsWith(ALARM_PREFIX) ? id.slice(ALARM_PREFIX.length) : null;
