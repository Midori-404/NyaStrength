/**
 * Unit conversion and formatting.
 *
 * Storage rule: every weight is stored in kilograms as a full-precision double and
 * every length in centimetres. Rounding happens ONLY for display / input stepping,
 * so converting lb → kg → lb is lossless for any value a user can type.
 */
import type { UnitSystem } from '../domain/enums';

export type WeightUnit = UnitSystem; // 'kg' | 'lb'
export type LengthUnit = 'cm' | 'in';

/** Exact international avoirdupois pound definition. */
export const KG_PER_LB = 0.45359237;
/** Exact international inch definition. */
export const CM_PER_IN = 2.54;

/** Upper bound for any single set load (kg). Generous: world-record lifts are < 600 kg. */
export const MAX_WEIGHT_KG = 2000;
export const MAX_REPS = 1000;

export function toKg(value: number, unit: WeightUnit): number {
  return unit === 'kg' ? value : value * KG_PER_LB;
}

export function fromKg(kg: number, unit: WeightUnit): number {
  return unit === 'kg' ? kg : kg / KG_PER_LB;
}

export function toCm(value: number, unit: LengthUnit): number {
  return unit === 'cm' ? value : value * CM_PER_IN;
}

export function fromCm(cm: number, unit: LengthUnit): number {
  return unit === 'cm' ? cm : cm / CM_PER_IN;
}

export function lengthUnitFor(system: UnitSystem): LengthUnit {
  return system === 'kg' ? 'cm' : 'in';
}

/** Round to a number of decimals without binary-float artefacts (1.005 → 1.01). */
export function roundDecimals(value: number, decimals: number): number {
  const factor = 10 ** decimals;
  return Math.round((value + Number.EPSILON * Math.sign(value)) * factor) / factor;
}

/** Round to the nearest multiple of `step` (e.g. 2.5 for barbell jumps). */
export function roundToStep(value: number, step: number): number {
  if (step <= 0 || !Number.isFinite(step)) throw new RangeError('step must be > 0');
  // Work in integer hundredths to avoid drift for steps like 1.25 or 0.5.
  const scaled = Math.round(value * 100);
  const stepScaled = Math.round(step * 100);
  return (Math.round(scaled / stepScaled) * stepScaled) / 100;
}

/**
 * Format a number for display: at most `maxDecimals`, trailing zeros trimmed.
 * 100 → "100", 102.5 → "102.5", 1.25 → "1.25", 224.99999 → "225".
 */
export function formatNumber(value: number, maxDecimals = 2): string {
  const rounded = roundDecimals(value, maxDecimals);
  // Avoid "-0"
  const safe = Object.is(rounded, -0) ? 0 : rounded;
  const fixed = safe.toFixed(maxDecimals);
  // Trim trailing zeros of the DECIMAL part only ("500" must stay "500").
  return fixed.includes('.') ? fixed.replace(/\.?0+$/, '') : fixed;
}

/** Display a stored kg value in the user's unit, e.g. "102.5". */
export function displayWeight(kg: number, unit: WeightUnit, maxDecimals = 2): string {
  return formatNumber(fromKg(kg, unit), maxDecimals);
}

/** Display with unit suffix, e.g. "102.5 kg". */
export function formatWeight(kg: number, unit: WeightUnit, maxDecimals = 2): string {
  return `${displayWeight(kg, unit, maxDecimals)} ${unit}`;
}

/** Large totals (volume) with thousands grouping: 12 345 kg → "12,345". */
export function formatLargeNumber(value: number): string {
  const rounded = Math.round(value);
  return rounded.toString().replace(/\B(?=(\d{3})+(?!\d))/g, ',');
}

export type ParseResult = { ok: true; value: number } | { ok: false; error: string };

/**
 * Parse a user-typed number. Accepts "82.5", "82,5" (comma decimal), surrounding spaces.
 * Rejects empty, non-numeric, negative, NaN/Infinity, more than 3 decimals.
 */
export function parseDecimalInput(text: string): ParseResult {
  const normalised = text.trim().replace(',', '.');
  if (normalised === '') return { ok: false, error: 'Enter a value' };
  if (!/^\d*\.?\d+$|^\d+\.$/.test(normalised)) return { ok: false, error: 'Not a valid number' };
  const value = Number(normalised);
  if (!Number.isFinite(value)) return { ok: false, error: 'Not a valid number' };
  const decimals = normalised.includes('.') ? (normalised.split('.')[1] ?? '').length : 0;
  if (decimals > 3) return { ok: false, error: 'Too many decimal places' };
  return { ok: true, value };
}

/** Parse a weight typed in `unit` and return canonical kg, validated against bounds. */
export function parseWeightInput(text: string, unit: WeightUnit): ParseResult {
  const parsed = parseDecimalInput(text);
  if (!parsed.ok) return parsed;
  const kg = toKg(parsed.value, unit);
  if (kg > MAX_WEIGHT_KG) {
    return { ok: false, error: `Maximum is ${displayWeight(MAX_WEIGHT_KG, unit, 0)} ${unit}` };
  }
  return { ok: true, value: kg };
}

/** Parse a rep count: whole numbers 0..MAX_REPS. */
export function parseRepsInput(text: string): ParseResult {
  const trimmed = text.trim();
  if (!/^\d+$/.test(trimmed)) return { ok: false, error: 'Reps must be a whole number' };
  const value = Number(trimmed);
  if (value > MAX_REPS) return { ok: false, error: `Maximum is ${MAX_REPS} reps` };
  return { ok: true, value };
}

/**
 * Default load step used by +/− steppers, expressed in the user's display unit.
 * kg: dumbbells/kettlebells usually jump 2 kg, everything else 2.5 kg (2 × 1.25 kg plates).
 * lb: 5 lb (2 × 2.5 lb plates, and the usual dumbbell jump).
 */
export function defaultIncrement(unit: WeightUnit, equipment: string): number {
  if (unit === 'kg') {
    return equipment === 'dumbbell' || equipment === 'kettlebell' ? 2 : 2.5;
  }
  return 5;
}

/**
 * Adjust a stored kg value by `deltaInUnit` expressed in the user's unit, and snap the
 * result to a clean value in that unit (so 225 lb + 5 lb is exactly 230 lb, not 229.9999).
 * Never returns a negative weight.
 */
export function stepWeightKg(currentKg: number, deltaInUnit: number, unit: WeightUnit): number {
  const current = fromKg(currentKg, unit);
  const next = Math.max(0, roundDecimals(current + deltaInUnit, 3));
  return toKg(next, unit);
}

/** Training volume in the user's unit with thousands grouping: 12345.6 kg → "12,346". */
export function formatVolume(kg: number, unit: WeightUnit): string {
  return formatLargeNumber(fromKg(kg, unit));
}
