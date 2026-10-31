/**
 * Progressive-overload suggestions ("double progression"), computed ONLY from recorded sets.
 *
 * Inputs: the exercise's recent workouts (newest first), the target rep range (from the
 * routine, else the user's default), the target RIR, the weight step and the display unit.
 *
 * Rules, evaluated on the TOP working weight of the most recent workout and its WEAKEST set at
 * that weight (the set that limits progress):
 *  1. Reached the top of the range on every top set (and, when RIR was logged, at or above the
 *     RIR target) → add one weight step, restart at the bottom of the range.
 *  2. Reached the top but closer to failure than the RIR target → repeat the weight.
 *  3. Inside the range → one more rep at the same weight, or one weight step at the bottom
 *     of the range (e.g. 80 × 9 → "80 × 10 or 82.5 × 8").
 *  4. Below the bottom of the range: once → repeat the weight and aim for the bottom;
 *     in two workouts in a row at that weight → deload ~10 %.
 * Bodyweight exercises (no load column) only get rep targets. Timed exercises get none.
 */
import type { LoadType, SetType } from '../domain/enums';
import { fromKg, roundToStep, toKg, type WeightUnit } from '../units/units';

export type RecentSet = {
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  rir: number | null;
};
export type RecentWorkout = { performedAt: number; sets: readonly RecentSet[] };

export type SuggestionOption = { weightKg: number | null; reps: number };
export type Suggestion = {
  kind: 'increase_weight' | 'add_reps' | 'repeat' | 'deload';
  options: SuggestionOption[];
  reason: string;
};

export type SuggestionInput = {
  recent: readonly RecentWorkout[];
  loadType: LoadType;
  repsMin: number;
  repsMax: number;
  targetRir: number | null;
  /** Weight step in the display unit (e.g. 2.5 kg, 5 lb). */
  step: number;
  unit: WeightUnit;
};

const working = (w: RecentWorkout) =>
  w.sets.filter((s) => s.setType !== 'warmup' && (s.reps ?? 0) >= 1);

function topWeightSets(sets: readonly RecentSet[]) {
  const top = Math.max(...sets.map((s) => s.weightKg ?? 0));
  return { top, atTop: sets.filter((s) => Math.abs((s.weightKg ?? 0) - top) < 1e-6) };
}

export function suggestNext(input: SuggestionInput): Suggestion | null {
  const { loadType, unit } = input;
  if (loadType === 'duration') return null;
  const repsMin = Math.max(1, Math.min(input.repsMin, input.repsMax));
  const repsMax = Math.max(input.repsMin, input.repsMax);
  const last = input.recent[0];
  if (!last) return null;
  const sets = working(last);
  if (sets.length === 0) return null;

  const fmtW = (kg: number) => `${Math.round(fromKg(kg, unit) * 100) / 100} ${unit}`;
  const stepped = (kg: number, steps: number) =>
    toKg(roundToStep(fromKg(kg, unit) + steps * input.step, input.step), unit);

  // Bodyweight: reps only.
  if (loadType === 'bodyweight_reps' || loadType === 'assisted_bodyweight') {
    const weakest = Math.min(...sets.map((s) => s.reps!));
    return {
      kind: 'add_reps',
      options: [{ weightKg: null, reps: weakest + 1 }],
      reason: `Your weakest set last time was ${weakest} reps. Aim for ${weakest + 1}.`,
    };
  }

  const { top, atTop } = topWeightSets(sets);
  const weakest = Math.min(...atTop.map((s) => s.reps!));
  const rirs = atTop.map((s) => s.rir).filter((r): r is number => r !== null);
  const tooHard =
    input.targetRir !== null && rirs.length > 0 && Math.min(...rirs) < input.targetRir;

  if (weakest >= repsMax) {
    if (tooHard) {
      return {
        kind: 'repeat',
        options: [{ weightKg: top, reps: repsMax }],
        reason: `You reached ${repsMax} reps at ${fmtW(top)}, but closer to failure than your RIR ${input.targetRir} target. Repeat the weight.`,
      };
    }
    const next = stepped(top, 1);
    return {
      kind: 'increase_weight',
      options: [{ weightKg: next, reps: repsMin }],
      reason: `You hit the top of your ${repsMin}–${repsMax} range at ${fmtW(top)} on every set. Add weight.`,
    };
  }

  if (weakest >= repsMin) {
    return {
      kind: 'add_reps',
      options: [
        { weightKg: top, reps: weakest + 1 },
        { weightKg: stepped(top, 1), reps: repsMin },
      ],
      reason: `You did ${weakest} reps at ${fmtW(top)}. Add a rep, or add weight and start again at ${repsMin}.`,
    };
  }

  // Below the range: was the previous workout at the same weight also below it?
  const previous = input.recent[1] ? working(input.recent[1]) : [];
  const prevTop = previous.length ? topWeightSets(previous) : null;
  const missedTwice =
    prevTop !== null &&
    Math.abs(prevTop.top - top) < 1e-6 &&
    Math.min(...prevTop.atTop.map((s) => s.reps!)) < repsMin;
  if (missedTwice) {
    const deload = toKg(roundToStep(fromKg(top, unit) * 0.9, input.step), unit);
    return {
      kind: 'deload',
      options: [{ weightKg: deload, reps: repsMin }],
      reason: `Below ${repsMin} reps at ${fmtW(top)} two workouts in a row. Drop about 10 % and build back up.`,
    };
  }
  return {
    kind: 'repeat',
    options: [{ weightKg: top, reps: repsMin }],
    reason: `You got ${weakest} reps at ${fmtW(top)}, below your ${repsMin}–${repsMax} range. Repeat the weight and aim for ${repsMin}.`,
  };
}

/** "80 kg × 10 or 82.5 kg × 8" */
export function formatOptions(s: Suggestion, unit: WeightUnit): string {
  return s.options
    .map((o) =>
      o.weightKg === null
        ? `${o.reps} reps`
        : `${Math.round(fromKg(o.weightKg, unit) * 100) / 100} ${unit} × ${o.reps}`,
    )
    .join(' or ');
}
