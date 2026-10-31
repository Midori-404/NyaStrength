import type { LoadType, SetType } from '@/core/domain/enums';
import { displayWeight, type WeightUnit } from '@/core/units/units';

export function formatDuration(seconds: number): string {
  if (seconds < 60) return `${seconds} s`;
  const m = Math.floor(seconds / 60);
  const s = seconds % 60;
  return s === 0 ? `${m} min` : `${m}:${s.toString().padStart(2, '0')}`;
}

/** "80 kg × 8", "BW × 10", "BW +20 kg × 6", "BW −30 kg × 8", "1:30". */
export function formatSetLine(
  set: { weightKg: number | null; reps: number | null; durationSeconds: number | null },
  loadType: LoadType,
  unit: WeightUnit,
): string {
  const reps = set.reps ?? 0;
  const w = set.weightKg;
  switch (loadType) {
    case 'duration':
      return formatDuration(set.durationSeconds ?? 0);
    case 'bodyweight_reps':
      return w ? `BW +${displayWeight(w, unit)} ${unit} × ${reps}` : `BW × ${reps}`;
    case 'weighted_bodyweight':
      return w ? `BW +${displayWeight(w, unit)} ${unit} × ${reps}` : `BW × ${reps}`;
    case 'assisted_bodyweight':
      return w ? `BW −${displayWeight(w, unit)} ${unit} × ${reps}` : `BW × ${reps}`;
    case 'weight_reps':
      return `${displayWeight(w ?? 0, unit)} ${unit} × ${reps}`;
  }
}

export const SET_TYPE_SHORT: Record<SetType, string> = {
  warmup: 'W',
  working: '',
  dropset: 'D',
  failure: 'F',
};

export const SET_TYPE_LABELS: Record<SetType, string> = {
  warmup: 'Warm-up',
  working: 'Working set',
  dropset: 'Drop set',
  failure: 'To failure',
};

/** Column header for the load column, or null when the exercise has no load column. */
export function loadColumnLabel(loadType: LoadType, unit: WeightUnit): string | null {
  switch (loadType) {
    case 'weight_reps':
      return unit;
    case 'weighted_bodyweight':
    case 'bodyweight_reps':
      return `+${unit}`;
    case 'assisted_bodyweight':
      return `−${unit}`;
    case 'duration':
      return null;
  }
}

/** Compact previous-performance label for the set table: "80×8", "BW×10", "+20×6", "1:30". */
export function formatPrevious(
  set: { weightKg: number | null; reps: number | null; durationSeconds: number | null } | undefined,
  loadType: LoadType,
  unit: WeightUnit,
): string {
  if (!set) return '—';
  if (loadType === 'duration')
    return set.durationSeconds ? formatDuration(set.durationSeconds) : '—';
  const reps = set.reps ?? 0;
  if (loadType === 'weight_reps') return `${displayWeight(set.weightKg ?? 0, unit)}×${reps}`;
  if (!set.weightKg) return `BW×${reps}`;
  const sign = loadType === 'assisted_bodyweight' ? '−' : '+';
  return `${sign}${displayWeight(set.weightKg, unit)}×${reps}`;
}
