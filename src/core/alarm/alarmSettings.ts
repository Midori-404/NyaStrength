/**
 * Alarm-style alert settings. Device-local (ringtones and volumes are per phone), validated on
 * read so a corrupted or older value falls back to defaults field by field.
 */
import { z } from 'zod';

/** app_kv key for the alarm settings. */
export const ALARM_SETTINGS_KEY = 'alarm.settings';

/** Volume choices: null = leave the phone's alarm volume as it is. */
export const ALARM_VOLUME_CHOICES = [null, 50, 75, 100] as const;

export const alarmSettingsSchema = z.object({
  vibrate: z.boolean(),
  /** Raise the alarm volume to this % while ringing (restored afterwards); null = phone's. */
  volumePercent: z.number().int().min(10).max(100).nullable(),
  /** The rest timer rings as an alarm (instead of a notification) when it ends. */
  restTimer: z.boolean(),
});
export type AlarmSettings = z.infer<typeof alarmSettingsSchema>;

export const DEFAULT_ALARM_SETTINGS: AlarmSettings = {
  vibrate: true,
  volumePercent: null,
  restTimer: false,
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
