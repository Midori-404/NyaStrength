/**
 * Estimated one-rep max (e1RM).
 *
 *  Epley:   1RM = w × (1 + r / 30)        (default)
 *  Brzycki: 1RM = w × 36 / (37 − r)
 *
 * A single rep IS the 1RM (both formulas return w). Sets above 12 reps are not used:
 * rep-max formulas become unreliable at high reps, so such sets produce no estimate.
 * The result is always presented to the user as an ESTIMATE.
 */
import type { E1rmFormula } from '../domain/enums';

export const E1RM_MAX_REPS = 12;

export const E1RM_FORMULA_LABELS: Record<E1rmFormula, { name: string; formula: string }> = {
  epley: { name: 'Epley', formula: 'weight × (1 + reps ÷ 30)' },
  brzycki: { name: 'Brzycki', formula: 'weight × 36 ÷ (37 − reps)' },
};

export function estimate1rm(
  weightKg: number | null,
  reps: number | null,
  formula: E1rmFormula = 'epley',
): number | null {
  if (weightKg === null || reps === null || !Number.isFinite(weightKg) || weightKg <= 0)
    return null;
  if (!Number.isInteger(reps) || reps < 1 || reps > E1RM_MAX_REPS) return null;
  if (reps === 1) return weightKg;
  return formula === 'brzycki' ? (weightKg * 36) / (37 - reps) : weightKg * (1 + reps / 30);
}
