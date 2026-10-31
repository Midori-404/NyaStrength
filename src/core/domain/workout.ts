import { z } from 'zod';

import { NOTE_CATEGORIES, SET_TYPES } from './enums';

/** Partial update of a logged set. null clears a value. */
export const setPatchSchema = z
  .object({
    setType: z.enum(SET_TYPES),
    weightKg: z
      .number()
      .min(0, 'Weight cannot be negative')
      .max(2000, 'Weight is too high')
      .nullable(),
    reps: z.number().int('Reps must be whole').min(0).max(1000, 'Too many reps').nullable(),
    durationSeconds: z.number().int().min(0).max(86400).nullable(),
    rir: z.number().int().min(0).max(10, 'RIR goes from 0 to 10').nullable(),
    rpe: z
      .number()
      .min(1, 'RPE goes from 1 to 10')
      .max(10, 'RPE goes from 1 to 10')
      .refine((v) => Number.isInteger(v * 2), 'RPE goes in steps of 0.5')
      .nullable(),
  })
  .partial()
  .strict();
export type SetPatch = z.input<typeof setPatchSchema>;

export const noteInputSchema = z.object({
  category: z.enum(NOTE_CATEGORIES),
  body: z.string().trim().min(1, 'Note is empty').max(5000),
});
export type NoteInput = z.input<typeof noteInputSchema>;

/** Default session name from the local hour. */
export function defaultWorkoutName(hour: number): string {
  if (hour < 5) return 'Night Workout';
  if (hour < 12) return 'Morning Workout';
  if (hour < 17) return 'Afternoon Workout';
  if (hour < 21) return 'Evening Workout';
  return 'Night Workout';
}

export const NOTE_CATEGORY_LABELS = {
  performance: 'Performance',
  fatigue: 'Fatigue',
  technique: 'Technique',
  injury: 'Injury / discomfort',
  general: 'General',
} as const;
