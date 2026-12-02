/**
 * Pure keypad logic for the live workout. Each field knows how to parse, display and step
 * its value; the keypad edits a text buffer that is committed to the database.
 */
import { fromKg, formatNumber, toKg, type WeightUnit } from '@/core/units/units';

export type SetField = 'weight' | 'reps' | 'rir' | 'rpe' | 'duration';
export type Key = '0' | '1' | '2' | '3' | '4' | '5' | '6' | '7' | '8' | '9' | '.' | 'backspace';

export type FieldSpec = {
  decimals: number;
  maxLength: number;
  /** Step for the − / + buttons, in display units. */
  step: number;
  min: number;
  max: number;
};

export function fieldSpec(field: SetField, unit: WeightUnit, weightStep: number): FieldSpec {
  switch (field) {
    case 'weight':
      return {
        decimals: 2,
        maxLength: 7,
        step: weightStep,
        min: 0,
        max: unit === 'kg' ? 2000 : 4409,
      };
    case 'reps':
      return { decimals: 0, maxLength: 4, step: 1, min: 0, max: 1000 };
    case 'rir':
      return { decimals: 0, maxLength: 2, step: 1, min: 0, max: 10 };
    case 'rpe':
      return { decimals: 1, maxLength: 4, step: 0.5, min: 1, max: 10 };
    case 'duration':
      return { decimals: 0, maxLength: 5, step: 15, min: 0, max: 86400 };
  }
}

/**
 * Applies a key. `fresh` means the field was just focused: the first digit REPLACES the
 * old value (like a calculator), backspace clears it.
 */
export function applyKey(buffer: string, key: Key, fresh: boolean, spec: FieldSpec): string {
  if (key === 'backspace') return fresh ? '' : buffer.slice(0, -1);
  const base = fresh ? '' : buffer;
  if (key === '.') {
    if (spec.decimals === 0 || base.includes('.')) return base;
    return base === '' ? '0.' : `${base}.`;
  }
  const next = base === '0' ? key : base + key;
  if (next.length > spec.maxLength) return base;
  const decimalPart = next.split('.')[1];
  if (decimalPart !== undefined && decimalPart.length > spec.decimals) return base;
  return next;
}

/** Buffer → number in display units, or null when empty / invalid / out of range. */
export function parseBuffer(buffer: string, spec: FieldSpec): number | null {
  if (buffer === '' || buffer === '.') return null;
  const value = Number(buffer);
  if (!Number.isFinite(value) || value < spec.min || value > spec.max) return null;
  if (spec.decimals === 0 && !Number.isInteger(value)) return null;
  return value;
}

/** − / + buttons. Starts from `fallback` (the greyed suggestion) when the buffer is empty. */
export function stepBuffer(
  buffer: string,
  direction: 1 | -1,
  spec: FieldSpec,
  fallback: number | null,
): string {
  const current = buffer === '' ? (fallback ?? 0) : Number(buffer);
  if (!Number.isFinite(current)) return buffer;
  let next = current + direction * spec.step;
  next = Math.min(spec.max, Math.max(spec.min, next));
  return formatNumber(next, spec.decimals);
}

// ---- Conversion between stored values and display buffers ----

export type SetValues = {
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
  rpe: number | null;
  durationSeconds: number | null;
};

/** Stored value of a field, in display units. */
export function displayValue(field: SetField, values: SetValues, unit: WeightUnit): number | null {
  switch (field) {
    case 'weight':
      return values.weightKg === null ? null : fromKg(values.weightKg, unit);
    case 'reps':
      return values.reps;
    case 'rir':
      return values.rir;
    case 'rpe':
      return values.rpe;
    case 'duration':
      return values.durationSeconds;
  }
}

export function toBuffer(field: SetField, values: SetValues, unit: WeightUnit): string {
  const v = displayValue(field, values, unit);
  if (v === null) return '';
  return formatNumber(v, field === 'weight' ? 2 : field === 'rpe' ? 1 : 0);
}

/** Display-unit number → patch for the repository (weights converted to kg). */
export function toPatch(field: SetField, value: number | null, unit: WeightUnit) {
  switch (field) {
    case 'weight':
      return { weightKg: value === null ? null : toKg(value, unit) };
    case 'reps':
      return { reps: value };
    case 'rir':
      return { rir: value };
    case 'rpe':
      return { rpe: value };
    case 'duration':
      return { durationSeconds: value };
  }
}

// ---- Entering a weight in the other unit ----

/**
 * The kg | lb switch on the keypad. A value that hasn't been typed over yet (`fresh`) is
 * converted, so it still means the same weight (100 kg → 220.46 lb). Digits the user has
 * already typed keep their number and are now read in the new unit (they typed 225 and meant
 * pounds).
 */
export function switchEntryUnit(
  buffer: string,
  fresh: boolean,
  from: WeightUnit,
  to: WeightUnit,
): string {
  if (from === to || !fresh || buffer === '' || buffer === '.') return buffer;
  const value = Number(buffer);
  if (!Number.isFinite(value)) return buffer;
  return formatNumber(fromKg(toKg(value, from), to), 2);
}

/** "= 102.06 kg": the entered weight in the workout's unit, shown while entering in the other. */
export function conversionHint(
  buffer: string,
  entryUnit: WeightUnit,
  workoutUnit: WeightUnit,
): string | null {
  if (entryUnit === workoutUnit || buffer === '' || buffer === '.') return null;
  const value = Number(buffer);
  if (!Number.isFinite(value)) return null;
  return `= ${formatNumber(fromKg(toKg(value, entryUnit), workoutUnit), 2)} ${workoutUnit}`;
}

/**
 * Whether a typed value equals the stored one at the precision the keypad shows. Comparing
 * more finely would rewrite (and round) a weight entered in the other unit just because its
 * cell was opened and closed.
 */
export function sameAsStored(value: number | null, stored: number | null, decimals: number) {
  if (value === null || stored === null) return value === stored;
  return formatNumber(value, decimals) === formatNumber(stored, decimals);
}

/** Order the "Next" key moves through. */
export function nextField(field: SetField, visible: readonly SetField[]): SetField | null {
  const i = visible.indexOf(field);
  return i >= 0 && i < visible.length - 1 ? visible[i + 1]! : null;
}
