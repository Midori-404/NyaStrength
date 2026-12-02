/**
 * NyaStrength's native alarm (Android): rings on the phone's ALARM audio stream with a strong
 * repeating vibration, like the system clock app, now (a test) or at a set time (a foreground
 * service plus a lock-screen alarm screen with Stop / Snooze). Not available in Expo Go, on iOS (a later
 * phase) or on the web: `NyaAlarm` is then null and callers fall back to notifications.
 */
import { requireOptionalNativeModule } from 'expo';

export type RingOptions = {
  /** Ringtone content URI; null = the phone's default alarm tone. */
  toneUri?: string | null;
  vibrate?: boolean;
  /** Vibration strength 1–255 on phones that can vary it (default 255, the strongest). */
  vibrationAmplitude?: number;
  /** Raise the alarm volume to this % of its maximum while ringing; null = leave it. */
  volumePercent?: number | null;
  /** Stops by itself after this many seconds (5–1800). */
  timeoutSeconds?: number;
};

export type AlarmCapabilities = {
  hasVibrator: boolean;
  /** Can vibrate at different strengths (the alarm uses the strongest). */
  hasAmplitudeControl: boolean;
  alarmVolume: number;
  alarmVolumeMax: number;
  defaultToneTitle: string | null;
  isRinging: boolean;
};

/** An alarm rung by the system at a set time, even with the app closed and the phone locked. */
export type AlarmSpec = RingOptions & {
  /** One alarm per id: scheduling the same id again replaces it (and silences it if ringing). */
  id: string;
  /** Epoch milliseconds. */
  triggerAtMillis: number;
  title: string;
  body?: string;
  /** 0 = no Snooze button. */
  snoozeSeconds?: number;
  /**
   * Weekly repeat: bit d = weekday d (0 = Sunday … 6 = Saturday) at repeatHour:repeatMinute,
   * local time. The phone sets the next time itself after each ring. 0 = rings once.
   */
  repeatWeekdays?: number;
  repeatHour?: number;
  repeatMinute?: number;
};

/** A built-in phone sound for the tone picker. */
export type AlarmTone = { uri: string; title: string; kind: 'alarm' | 'ringtone' };

export type ScheduledAlarm = { id: string; triggerAtMillis: number; snoozed: boolean };

export type AlarmChange = {
  ringingId: string | null;
  title: string | null;
  /** Snooze length of the ringing alarm (0 = no Snooze). */
  snoozeSeconds: number;
};

export type AlarmPermissions = {
  exactAlarms: boolean;
  fullScreen: boolean;
  notifications: boolean;
  batteryUnrestricted: boolean;
};

export type AlarmSettingKind = 'exactAlarms' | 'fullScreen' | 'notifications' | 'battery';

export type NyaAlarmModule = {
  getCapabilitiesAsync(): Promise<AlarmCapabilities>;
  getTonesAsync(): Promise<AlarmTone[]>;
  startRingingAsync(options: RingOptions): Promise<void>;
  /** Stops a test, or the scheduled alarm ringing now. */
  stopRingingAsync(): Promise<void>;
  snoozeAsync(): Promise<void>;
  isRinging(): boolean;
  getRingingAlarmId(): string | null;
  scheduleAlarmAsync(alarm: AlarmSpec): Promise<boolean>;
  cancelAlarmAsync(id: string): Promise<void>;
  getScheduledAlarmsAsync(): Promise<ScheduledAlarm[]>;
  getPermissionsAsync(): Promise<AlarmPermissions>;
  openSettingsAsync(kind: AlarmSettingKind): Promise<boolean>;
  addListener(event: 'onAlarmChange', listener: (change: AlarmChange) => void): { remove(): void };
};

export const NyaAlarm = requireOptionalNativeModule<NyaAlarmModule>('NyaAlarm');
