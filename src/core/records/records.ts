/**
 * Personal-record detection.
 *
 * Clearly defined rules (so not every heavier set is called a PR):
 *  - Only COMPLETED, NON-WARM-UP sets with at least 1 rep count.
 *  - The FIRST time an exercise is performed sets a baseline: no PRs.
 *  - Each workout is compared with the best of ALL EARLIER workouts. Within one workout only
 *    the best set per record type counts (never two PRs of the same type in one workout).
 *  - max_weight      heaviest set weight, strictly greater than any earlier set.
 *  - e1rm            best estimated 1RM (sets of ≤ 12 reps), strictly greater than before.
 *  - reps_at_weight  more reps than ever done at that weight OR HEAVIER. Not awarded for the
 *                    set that already earned max_weight (it would be trivially true), and it
 *                    requires an earlier set at ≥ that weight to compare against.
 *  - session_volume  this exercise's volume in the workout is greater than in any earlier one.
 *  - Comparisons use a small tolerance so float noise never creates a PR.
 *
 * Load types: weight records (max_weight, e1rm, session_volume) apply to exercises logged
 * with a weight (weight × reps, weighted bodyweight → added weight). Pure bodyweight and
 * assisted exercises get rep records only. Timed exercises get none.
 */
import type { E1rmFormula, LoadType, RecordType, SetType } from '../domain/enums';
import { estimate1rm } from '../e1rm/e1rm';
import { exerciseTotals } from '../volume/volume';

const EPS = 1e-6;

export type PerformanceSet = {
  id: string;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  isCompleted: boolean;
};

export type Performance = {
  sessionId: string;
  sessionExerciseId: string;
  performedAt: number;
  bodyweightKg: number | null;
  sets: readonly PerformanceSet[];
};

export type RecordEvent = {
  recordType: RecordType;
  sessionId: string;
  sessionExerciseId: string;
  setId: string | null;
  value: number;
  weightKg: number | null;
  reps: number | null;
  previousValue: number | null;
  achievedAt: number;
};

export function recordTypesFor(loadType: LoadType): RecordType[] {
  switch (loadType) {
    case 'weight_reps':
    case 'weighted_bodyweight':
      return ['max_weight', 'e1rm', 'reps_at_weight', 'session_volume'];
    case 'bodyweight_reps':
    case 'assisted_bodyweight':
      return ['reps_at_weight'];
    case 'duration':
      return [];
  }
}

type Scored = { id: string; w: number; r: number };

function scoredSets(p: Performance, loadType: LoadType): Scored[] {
  const usesWeight = loadType === 'weight_reps' || loadType === 'weighted_bodyweight';
  return p.sets
    .filter((s) => s.isCompleted && s.setType !== 'warmup' && (s.reps ?? 0) >= 1)
    .map((s) => ({ id: s.id, w: usesWeight ? (s.weightKg ?? 0) : 0, r: s.reps! }));
}

/**
 * Replays an exercise's history (any order; sorted here) and returns every PR event.
 * Deterministic: the same history always yields the same events.
 */
export function detectRecords(
  history: readonly Performance[],
  loadType: LoadType,
  formula: E1rmFormula = 'epley',
): RecordEvent[] {
  const types = new Set(recordTypesFor(loadType));
  if (types.size === 0) return [];
  const sorted = [...history].sort(
    (a, b) => a.performedAt - b.performedAt || a.sessionId.localeCompare(b.sessionId),
  );

  const events: RecordEvent[] = [];
  let seenAny = false;
  let bestWeight = -Infinity;
  let bestE1rm = -Infinity;
  let bestVolume = -Infinity;
  // All earlier (weight, reps) pairs, for "reps at this weight or heavier".
  const earlier: { w: number; r: number }[] = [];
  const maxRepsAtOrAbove = (w: number) => {
    let best = -Infinity;
    for (const e of earlier) if (e.w >= w - EPS && e.r > best) best = e.r;
    return best;
  };

  for (const p of sorted) {
    const sets = scoredSets(p, loadType);
    if (sets.length === 0) continue;
    const base = {
      sessionId: p.sessionId,
      sessionExerciseId: p.sessionExerciseId,
      achievedAt: p.performedAt,
    };

    // Session bests
    const heaviest = sets.reduce((a, b) =>
      b.w > a.w + EPS || (Math.abs(b.w - a.w) <= EPS && b.r > a.r) ? b : a,
    );
    let bestEst: { set: Scored; value: number } | null = null;
    for (const s of sets) {
      const v = estimate1rm(s.w, s.r, formula);
      if (v !== null && (!bestEst || v > bestEst.value + EPS)) bestEst = { set: s, value: v };
    }
    const volume = exerciseTotals(
      p.sets.map((s) => ({ ...s, weightKg: s.weightKg, reps: s.reps })),
      loadType,
      p.bodyweightKg,
    ).volumeKg;

    if (seenAny) {
      let weightPrSetId: string | null = null;
      if (types.has('max_weight') && heaviest.w > bestWeight + EPS && heaviest.w > 0) {
        weightPrSetId = heaviest.id;
        events.push({
          ...base,
          recordType: 'max_weight',
          setId: heaviest.id,
          value: heaviest.w,
          weightKg: heaviest.w,
          reps: heaviest.r,
          previousValue: Number.isFinite(bestWeight) ? bestWeight : null,
        });
      }
      if (types.has('e1rm') && bestEst && bestEst.value > bestE1rm + EPS) {
        events.push({
          ...base,
          recordType: 'e1rm',
          setId: bestEst.set.id,
          value: bestEst.value,
          weightKg: bestEst.set.w,
          reps: bestEst.set.r,
          previousValue: Number.isFinite(bestE1rm) ? bestE1rm : null,
        });
      }
      if (types.has('reps_at_weight')) {
        // Best qualifying set: heaviest first, then most reps.
        let pick: { set: Scored; previous: number } | null = null;
        for (const s of sets) {
          if (s.id === weightPrSetId) continue;
          const previous = maxRepsAtOrAbove(s.w);
          if (!Number.isFinite(previous) || s.r <= previous) continue;
          if (
            !pick ||
            s.w > pick.set.w + EPS ||
            (Math.abs(s.w - pick.set.w) <= EPS && s.r > pick.set.r)
          ) {
            pick = { set: s, previous };
          }
        }
        if (pick) {
          events.push({
            ...base,
            recordType: 'reps_at_weight',
            setId: pick.set.id,
            value: pick.set.r,
            weightKg: pick.set.w,
            reps: pick.set.r,
            previousValue: pick.previous,
          });
        }
      }
      if (types.has('session_volume') && volume > 0 && volume > bestVolume + EPS) {
        events.push({
          ...base,
          recordType: 'session_volume',
          setId: null,
          value: volume,
          weightKg: null,
          reps: null,
          previousValue: Number.isFinite(bestVolume) ? bestVolume : null,
        });
      }
    }

    // Fold this workout into the running bests.
    seenAny = true;
    bestWeight = Math.max(bestWeight, heaviest.w);
    if (bestEst) bestE1rm = Math.max(bestE1rm, bestEst.value);
    if (volume > 0) bestVolume = Math.max(bestVolume, volume);
    for (const s of sets) earlier.push({ w: s.w, r: s.r });
  }
  return events;
}

export const RECORD_TYPE_LABELS: Record<RecordType, string> = {
  max_weight: 'Heaviest weight',
  e1rm: 'Estimated 1RM',
  reps_at_weight: 'Most reps at weight',
  session_volume: 'Best workout volume',
};
