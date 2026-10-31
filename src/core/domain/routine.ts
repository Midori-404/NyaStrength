import { z } from 'zod';

import { SET_TYPES, SPLIT_TYPES } from './enums';

const optionalInt = (min: number, max: number) => z.number().int().min(min).max(max).nullable();
const rpe = z
  .number()
  .min(1)
  .max(10)
  .refine((v) => Number.isInteger(v * 2), 'RPE goes in steps of 0.5')
  .nullable();

export const templateSetSchema = z
  .object({
    id: z.string().optional(),
    setType: z.enum(SET_TYPES),
    targetRepsMin: optionalInt(0, 1000),
    targetRepsMax: optionalInt(0, 1000),
    targetWeightKg: z.number().min(0).max(2000).nullable(),
    targetDurationSeconds: optionalInt(0, 86400),
    targetRir: optionalInt(0, 10),
    targetRpe: rpe,
  })
  .refine(
    (s) =>
      s.targetRepsMin === null || s.targetRepsMax === null || s.targetRepsMin <= s.targetRepsMax,
    { message: 'Minimum reps must not exceed maximum reps', path: ['targetRepsMax'] },
  );

export const templateExerciseSchema = z.object({
  id: z.string().optional(),
  exerciseId: z.string().min(1),
  supersetGroupId: z.string().nullable(),
  restSeconds: optionalInt(0, 3600),
  instructions: z.string().trim().max(1000).nullable(),
  sets: z.array(templateSetSchema).min(1, 'Each exercise needs at least one set').max(50),
});

export const templateDraftSchema = z.object({
  id: z.string().optional(),
  name: z.string().trim().min(1, 'Give the routine a name').max(100),
  programId: z.string().nullable(),
  dayLabel: z.string().trim().max(40).nullable(),
  notes: z.string().trim().max(2000).nullable(),
  exercises: z.array(templateExerciseSchema).min(1, 'Add at least one exercise').max(60),
});

export type TemplateSetDraft = z.input<typeof templateSetSchema>;
export type TemplateExerciseDraft = z.input<typeof templateExerciseSchema>;
export type TemplateDraft = z.input<typeof templateDraftSchema>;

export const programInputSchema = z.object({
  name: z.string().trim().min(1, 'Give the program a name').max(100),
  splitType: z.enum(SPLIT_TYPES),
  notes: z.string().trim().max(2000).nullable().optional(),
});
export type ProgramInput = z.input<typeof programInputSchema>;

export function emptyTemplateSet(): TemplateSetDraft {
  return {
    setType: 'working',
    targetRepsMin: null,
    targetRepsMax: null,
    targetWeightKg: null,
    targetDurationSeconds: null,
    targetRir: null,
    targetRpe: null,
  };
}
