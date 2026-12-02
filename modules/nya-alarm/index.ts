/**
 * NyaStrength's native alarm (Android): rings on the phone's ALARM audio stream with a strong
 * repeating vibration, like the system clock app. Not available in Expo Go, on iOS (a later
 * phase) or on the web: `NyaAlarm` is then null and callers fall back to notifications.
 */
import { requireOptionalNativeModule } from 'expo';

export type RingOptions = {
  /** Ringtone content URI; null = the phone's default alarm tone. */
  toneUri?: string | null;
  vibrate?: boolean;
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

export type NyaAlarmModule = {
  getCapabilitiesAsync(): Promise<AlarmCapabilities>;
  startRingingAsync(options: RingOptions): Promise<void>;
  stopRingingAsync(): Promise<void>;
  isRinging(): boolean;
};

export const NyaAlarm = requireOptionalNativeModule<NyaAlarmModule>('NyaAlarm');
