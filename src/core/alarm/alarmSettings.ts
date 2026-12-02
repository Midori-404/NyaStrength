/**
 * Alarm-style alert settings. Device-local (ringtones and volumes are per phone), validated on
 * read so a corrupted or older value falls back to defaults field by field.
 */
import { z } from 'zod';

/** app_kv key for the alarm settings. */
export const ALARM_SETTINGS_KEY = 'alarm.settings';

/** Volume choices: null = leave the phone's alarm volume as it is. */
export const ALARM_VOLUME_CHOICES = [null, 50, 75, 100] as const;
export const VIBRATION_STRENGTHS = ['gentle', 'medium', 'strong'] as const;
export type VibrationStrength = (typeof VIBRATION_STRENGTHS)[number];
export const REST_SNOOZE_CHOICES = [15, 30, 60, 90] as const;
export const REMINDER_SNOOZE_CHOICES = [5, 10, 15, 30] as const;
export const RING_MINUTES_CHOICES = [1, 3, 5, 10] as const;

export const alarmSettingsSchema = z.object({
  vibrate: z.boolean(),
  /** Raise the alarm volume to this % while ringing (restored afterwards); null = phone's. */
  volumePercent: z.number().int().min(10).max(100).nullable(),
  vibrationStrength: z.enum(VIBRATION_STRENGTHS),
  /** A built-in phone sound; null = the phone's default alarm tone. */
  tone: z.object({ uri: z.string().min(1), title: z.string() }).nullable(),
  /** An alarm nobody stops rings this long, then leaves a "missed" notification. */
  ringMinutes: z.number().int().min(1).max(30),
  /** The rest timer rings as an alarm (instead of a notification) when it ends. */
  restTimer: z.boolean(),
  /** Snooze on a rest alarm = this much more rest. */
  restSnoozeSeconds: z.number().int().min(10).max(600),
  /** Workout reminders ring as alarms. */
  reminders: z.boolean(),
  reminderSnoozeMinutes: z.number().int().min(1).max(60),
});
export type AlarmSettings = z.infer<typeof alarmSettingsSchema>;

export const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  vibrate: true,
  volumePercent: null,
  vibrationStrength: 'strong',
  tone: null,
  ringMinutes: 5,
  restTimer: false,
  restSnoozeSeconds: 30,
  reminders: false,
  reminderSnoozeMinutes: 10,
};

export function parseAlarmSettings(value: unknown): AlarmSettings {
  const partial = (typeof value === 'object' && value !== null ? value : {}) as Record<
    string,
    unknown
  >;
  const out: AlarmSettings = { ...DEFAULT_ALARM_SETTINGS };
  for (const key of Object.keys(DEFAULT_ALARM_SETTINGS) as (keyof AlarmSettings)[]) {
    const field = alarmSettingsSchema.shape[key].safeParse(partial[key]);
    if (field.success) (out as Record<string, unknown>)[key] = field.data;
  }
  return out;
}

/** "Phone volume" / "75%" for the volume choice. */
export function volumeLabel(percent: number | null): string {
  return percent === null ? 'Phone' : `${percent}%`;
}

/** Vibration amplitude (1–255) for phones that can vary strength. */
export function vibrationAmplitude(strength: VibrationStrength): number {
  return strength === 'gentle' ? 85 : strength === 'medium' ? 170 : 255;
}

export const VIBRATION_LABELS: Record<VibrationStrength, string> = {
  gentle: 'Gentle',
  medium: 'Medium',
  strong: 'Strong',
};

/** "30 s", "1 min", "1:30 min". */
export function formatSeconds(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m}:${String(s).padStart(2, '0')} min`;
}

/** Reads the saved settings (defaults for anything missing or invalid). */
export async function readAlarmSettings(kv: {
  get<T>(key: string, schema: z.ZodType<T>): Promise<T | null>;
}): Promise<AlarmSettings> {
  return parseAlarmSettings(await kv.get(ALARM_SETTINGS_KEY, z.unknown()));
}
