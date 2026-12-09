/**
 * Synced user preferences stored as JSON on the profile row.
 * Validated with zod on every read and write so corrupted / older JSON never crashes the app.
 */
import { z } from 'zod';

import { EQUIPMENT, type Equipment, type UnitSystem } from './enums';

export const plateSchema = z.object({
  /** Plate weight in the inventory's own unit (a 45 lb plate is stored as 45 in the lb set). */
  weight: z.number().positive().max(100),
  /** Number of PAIRS available (one per side). */
  pairs: z.number().int().min(0).max(20),
});
export type Plate = z.infer<typeof plateSchema>;

export const plateInventorySchema = z.object({
  barWeight: z.number().min(0).max(100),
  collarWeight: z.number().min(0).max(10),
  plates: z.array(plateSchema).max(20),
});
export type PlateInventory = z.infer<typeof plateInventorySchema>;

export const equipmentSettingsSchema = z.object({
  plates: z.object({ kg: plateInventorySchema, lb: plateInventorySchema }),
  owned: z.array(z.enum(EQUIPMENT)),
  /** Optional stepper increments per equipment type, in the user's display unit. */
  increments: z.partialRecord(z.enum(EQUIPMENT), z.number().positive().max(50)),
});
export type EquipmentSettings = z.infer<typeof equipmentSettingsSchema>;

export const trainingPreferencesSchema = z.object({
  autoStartRestTimer: z.boolean(),
  restTimerSound: z.boolean(),
  restTimerHaptics: z.boolean(),
  keepScreenAwake: z.boolean(),
  showRir: z.boolean(),
  showRpe: z.boolean(),
  defaultRepRange: z
    .object({ min: z.number().int().min(1).max(100), max: z.number().int().min(1).max(100) })
    .refine((r) => r.min <= r.max, 'min must be ≤ max'),
  targetRir: z.number().int().min(0).max(10),
  /**
   * Finish an open workout after this many minutes without activity (it ends at the last
   * activity, so the idle time is not counted). Null = never.
   */
  autoFinishIdleMinutes: z.number().int().min(5).max(600).nullable(),
});
export type TrainingPreferences = z.infer<typeof trainingPreferencesSchema>;

export const DEFAULT_KG_PLATES: PlateInventory = {
  barWeight: 20,
  collarWeight: 0,
  plates: [25, 20, 15, 10, 5, 2.5, 1.25, 0.5].map((weight) => ({ weight, pairs: 4 })),
};

export const DEFAULT_LB_PLATES: PlateInventory = {
  barWeight: 45,
  collarWeight: 0,
  plates: [55, 45, 35, 25, 10, 5, 2.5, 1.25].map((weight) => ({ weight, pairs: 4 })),
};

export const DEFAULT_EQUIPMENT_SETTINGS: EquipmentSettings = {
  plates: { kg: DEFAULT_KG_PLATES, lb: DEFAULT_LB_PLATES },
  owned: [...EQUIPMENT] as Equipment[],
  increments: {},
};

export const DEFAULT_TRAINING_PREFERENCES: TrainingPreferences = {
  autoStartRestTimer: true,
  restTimerSound: true,
  restTimerHaptics: true,
  keepScreenAwake: true,
  // Off for new installs: most people never fill it in (switch in Profile → Workout).
  showRir: false,
  showRpe: false,
  defaultRepRange: { min: 8, max: 12 },
  targetRir: 1,
  autoFinishIdleMinutes: 30,
};

/** Parse stored JSON, falling back to defaults field-by-field rather than failing. */
export function parseEquipmentSettings(value: unknown): EquipmentSettings {
  const parsed = equipmentSettingsSchema.safeParse(value);
  if (parsed.success) return parsed.data;
  const partial = (typeof value === 'object' && value !== null ? value : {}) as Record<
    string,
    unknown
  >;
  const plates = (partial.plates ?? {}) as Record<string, unknown>;
  const kg = plateInventorySchema.safeParse(plates.kg);
  const lb = plateInventorySchema.safeParse(plates.lb);
  const owned = z.array(z.enum(EQUIPMENT)).safeParse(partial.owned);
  return {
    plates: {
      kg: kg.success ? kg.data : DEFAULT_KG_PLATES,
      lb: lb.success ? lb.data : DEFAULT_LB_PLATES,
    },
    owned: owned.success ? owned.data : DEFAULT_EQUIPMENT_SETTINGS.owned,
    increments: {},
  };
}

export function parseTrainingPreferences(value: unknown): TrainingPreferences {
  const partial = (typeof value === 'object' && value !== null ? value : {}) as Record<
    string,
    unknown
  >;
  const merged = { ...DEFAULT_TRAINING_PREFERENCES, ...partial };
  const parsed = trainingPreferencesSchema.safeParse(merged);
  return parsed.success ? parsed.data : DEFAULT_TRAINING_PREFERENCES;
}

export function plateInventoryFor(settings: EquipmentSettings, unit: UnitSystem): PlateInventory {
  return settings.plates[unit];
}
