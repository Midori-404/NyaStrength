/**
 * Workout reminders: weekday masks, descriptions and the next occurrence. Pure.
 * Weekdays are 0 = Sunday … 6 = Saturday (JavaScript's Date#getDay); the mask has bit d set
 * for weekday d.
 */
import { addDays, setHours, setMinutes, startOfDay } from 'date-fns';
import { z } from 'zod';

export const ALL_DAYS = 0b1111111;
const DAY_NAMES = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];

export const reminderInputSchema = z.object({
  weekdays: z.number().int().min(1, 'Choose at least one day').max(ALL_DAYS),
  hour: z.number().int().min(0).max(23),
  minute: z.number().int().min(0).max(59),
  templateId: z.string().nullable(),
  enabled: z.boolean(),
});
export type ReminderInput = z.infer<typeof reminderInputSchema>;

export const hasDay = (mask: number, day: number) => (mask & (1 << day)) !== 0;
export const toggleDay = (mask: number, day: number) => mask ^ (1 << day);

export function daysOf(mask: number): number[] {
  return [0, 1, 2, 3, 4, 5, 6].filter((d) => hasDay(mask, d));
}

/** Weekdays in display order for a week that starts on `weekStartsOn`. */
export function orderedDays(weekStartsOn: 0 | 1 | 6): number[] {
  return Array.from({ length: 7 }, (_, i) => (weekStartsOn + i) % 7);
}

/** Expo weekly triggers number weekdays 1–7 with 1 = Sunday. */
export function expoWeekdays(mask: number): number[] {
  return daysOf(mask).map((d) => d + 1);
}

export function describeDays(mask: number, weekStartsOn: 0 | 1 | 6 = 1): string {
  if (mask === ALL_DAYS) return 'Every day';
  if (mask === 0b0111110) return 'Weekdays';
  if (mask === 0b1000001) return 'Weekends';
  return orderedDays(weekStartsOn)
    .filter((d) => hasDay(mask, d))
    .map((d) => DAY_NAMES[d])
    .join(', ');
}

export function formatClock(hour: number, minute: number): string {
  return `${String(hour).padStart(2, '0')}:${String(minute).padStart(2, '0')}`;
}

/** The next time the reminder fires strictly after `now` (local time, DST-safe). */
export function nextOccurrence(
  r: { weekdays: number; hour: number; minute: number },
  now: number,
): number | null {
  if (r.weekdays === 0) return null;
  for (let i = 0; i <= 7; i++) {
    const day = addDays(startOfDay(now), i);
    if (!hasDay(r.weekdays, day.getDay())) continue;
    const at = setMinutes(setHours(day, r.hour), r.minute).getTime();
    if (at > now) return at;
  }
  return null;
}
