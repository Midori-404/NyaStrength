/**
 * Training volume and session totals.
 *
 * Rules (documented in DEVELOPMENT.md):
 *  - Only COMPLETED, NON-WARM-UP sets count toward volume, set count and reps.
 *  - Volume is computed PER SET (weight × reps) and summed, so sets with different weights
 *    are handled correctly: Σ (wᵢ × rᵢ), never (avg weight × total reps × sets).
 *  - Load by exercise type:
 *      weight_reps          external weight
 *      bodyweight_reps      body weight (0 if unknown)
 *      weighted_bodyweight  body weight + added weight (added weight only if body weight unknown)
 *      assisted_bodyweight  max(0, body weight − assistance) (0 if unknown)
 *      duration             0 (holds are tracked by time, not volume)
 */
import type { LoadType, SetType } from '../domain/enums';

export type VolumeSet = {
  setType: SetType;
  isCompleted: boolean;
  weightKg: number | null;
  reps: number | null;
};

export function countsTowardTotals(set: Pick<VolumeSet, 'setType' | 'isCompleted'>): boolean {
  return set.isCompleted && set.setType !== 'warmup';
}

/** Effective load (kg) moved per rep for a set. */
export function effectiveLoadKg(
  loadType: LoadType,
  weightKg: number | null,
  bodyweightKg: number | null,
): number {
  const w = weightKg ?? 0;
  const bw = bodyweightKg ?? null;
  switch (loadType) {
    case 'weight_reps':
      return w;
    case 'bodyweight_reps':
      return bw ?? 0;
    case 'weighted_bodyweight':
      return (bw ?? 0) + w;
    case 'assisted_bodyweight':
      return bw === null ? 0 : Math.max(0, bw - w);
    case 'duration':
      return 0;
  }
}

export function setVolumeKg(
  set: VolumeSet,
  loadType: LoadType,
  bodyweightKg: number | null = null,
): number {
  if (!countsTowardTotals(set) || loadType === 'duration') return 0;
  return effectiveLoadKg(loadType, set.weightKg, bodyweightKg) * (set.reps ?? 0);
}

export type Totals = { volumeKg: number; sets: number; reps: number };

export const EMPTY_TOTALS: Totals = { volumeKg: 0, sets: 0, reps: 0 };

export function exerciseTotals(
  sets: readonly VolumeSet[],
  loadType: LoadType,
  bodyweightKg: number | null = null,
): Totals {
  let volumeKg = 0;
  let count = 0;
  let reps = 0;
  for (const set of sets) {
    if (!countsTowardTotals(set)) continue;
    count += 1;
    if (loadType !== 'duration') reps += set.reps ?? 0;
    volumeKg += setVolumeKg(set, loadType, bodyweightKg);
  }
  return { volumeKg, sets: count, reps };
}

export function sumTotals(parts: readonly Totals[]): Totals {
  return parts.reduce(
    (acc, t) => ({
      volumeKg: acc.volumeKg + t.volumeKg,
      sets: acc.sets + t.sets,
      reps: acc.reps + t.reps,
    }),
    EMPTY_TOTALS,
  );
}

export function sessionTotals(
  exercises: readonly { loadType: LoadType; sets: readonly VolumeSet[] }[],
  bodyweightKg: number | null = null,
): Totals {
  return sumTotals(exercises.map((e) => exerciseTotals(e.sets, e.loadType, bodyweightKg)));
}
