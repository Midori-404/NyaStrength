import { z } from 'zod';

import {
  EQUIPMENT,
  EXERCISE_CATEGORIES,
  LOAD_TYPES,
  MOVEMENT_PATTERNS,
  MUSCLE_GROUPS,
} from './enums';

/** Validation for creating / editing a custom exercise. */
export const exerciseInputSchema = z
  .object({
    name: z.string().trim().min(1, 'Name is required').max(100, 'Name is too long'),
    primaryMuscle: z.enum(MUSCLE_GROUPS, { message: 'Choose a primary muscle' }),
    secondaryMuscles: z.array(z.enum(MUSCLE_GROUPS)).max(MUSCLE_GROUPS.length),
    equipment: z.enum(EQUIPMENT, { message: 'Choose the equipment' }),
    category: z.enum(EXERCISE_CATEGORIES),
    movementPattern: z.enum(MOVEMENT_PATTERNS),
    loadType: z.enum(LOAD_TYPES),
    instructions: z.array(z.string().trim().min(1).max(500)).max(20),
    isUnilateral: z.boolean(),
  })
  .strict()
  .transform((v) => ({
    ...v,
    // Secondary muscles: unique and never the primary muscle.
    secondaryMuscles: [...new Set(v.secondaryMuscles)].filter((m) => m !== v.primaryMuscle),
  }));

export type ExerciseInput = z.input<typeof exerciseInputSchema>;

/** Split free-text instructions (one step per line) into steps. */
export function instructionsFromText(text: string): string[] {
  return text
    .split(/\r?\n/)
    .map((line) => line.replace(/^\s*(\d+[.)]|[-*•])\s*/, '').trim())
    .filter(Boolean)
    .slice(0, 20);
}
