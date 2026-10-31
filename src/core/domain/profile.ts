import { z } from 'zod';

import { E1RM_FORMULAS, UNIT_SYSTEMS } from './enums';
import { equipmentSettingsSchema, trainingPreferencesSchema } from './settings';

/** Validation for user-editable profile fields. All fields optional for partial updates. */
export const profileUpdateSchema = z
  .object({
    displayName: z.string().trim().max(60).nullable(),
    unitSystem: z.enum(UNIT_SYSTEMS),
    heightCm: z.number().min(50).max(300).nullable(),
    birthYear: z
      .number()
      .int()
      .min(1900)
      .max(new Date().getFullYear() - 10)
      .nullable(),
    defaultRestSeconds: z.number().int().min(0).max(3600),
    e1rmFormula: z.enum(E1RM_FORMULAS),
    suggestionsEnabled: z.boolean(),
    weekStartsOn: z.union([z.literal(0), z.literal(1), z.literal(6)]),
    equipment: equipmentSettingsSchema,
    trainingPrefs: trainingPreferencesSchema,
  })
  .partial()
  .strict();

export type ProfileUpdate = z.infer<typeof profileUpdateSchema>;
