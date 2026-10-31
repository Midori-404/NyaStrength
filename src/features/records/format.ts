import type { LoadType, RecordType } from '@/core/domain/enums';
import { RECORD_TYPE_LABELS } from '@/core/records/records';
import { displayWeight, formatVolume, type WeightUnit } from '@/core/units/units';

export type RecordLike = {
  recordType: RecordType;
  loadType: LoadType;
  value: number;
  weightKg: number | null;
  reps: number | null;
  previousValue: number | null;
};

function weightText(kg: number, unit: WeightUnit, loadType: LoadType) {
  const w = `${displayWeight(kg, unit)} ${unit}`;
  return loadType === 'weighted_bodyweight' ? `BW +${w}` : w;
}

/** Main line, e.g. "105 kg × 3", "Est. 1RM 120.3 kg", "10 reps at 80 kg", "4,560 kg". */
export function formatRecordValue(r: RecordLike, unit: WeightUnit): string {
  switch (r.recordType) {
    case 'max_weight':
      return `${weightText(r.value, unit, r.loadType)} × ${r.reps ?? 1}`;
    case 'e1rm':
      return `Est. 1RM ${displayWeight(r.value, unit, 1)} ${unit}`;
    case 'reps_at_weight':
      return r.weightKg && r.weightKg > 0
        ? `${r.value} reps at ${weightText(r.weightKg, unit, r.loadType)}`
        : `${r.value} reps`;
    case 'session_volume':
      return `${formatVolume(r.value, unit)} ${unit} volume`;
  }
}

/** Previous record, e.g. "previous 100 kg". */
export function formatPrevious(r: RecordLike, unit: WeightUnit): string | null {
  if (r.previousValue === null) return null;
  switch (r.recordType) {
    case 'max_weight':
      return `previous ${weightText(r.previousValue, unit, r.loadType)}`;
    case 'e1rm':
      return `previous ${displayWeight(r.previousValue, unit, 1)} ${unit}`;
    case 'reps_at_weight':
      return `previous ${r.previousValue} reps`;
    case 'session_volume':
      return `previous ${formatVolume(r.previousValue, unit)} ${unit}`;
  }
}

export function recordTitle(r: Pick<RecordLike, 'recordType'>): string {
  return RECORD_TYPE_LABELS[r.recordType];
}
