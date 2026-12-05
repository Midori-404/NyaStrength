import type { RecordView } from '@/data/repositories/sessionRepository';

export type ExerciseBest = {
  exerciseId: string;
  exerciseName: string;
  /** Heaviest set (or, for bodyweight exercises, most reps). */
  top: RecordView | null;
  /** Best estimated 1RM, when the exercise has one. */
  e1rm: RecordView | null;
  /** When the exercise last set any record. */
  lastAt: number;
};

const better = (a: RecordView | null, b: RecordView) => (!a || b.value > a.value ? b : a);

/**
 * One entry per exercise with its current bests, most recently improved first. Records are
 * successive bests, so the highest value of each kind is the current one.
 */
export function bestPerExercise(records: readonly RecordView[]): ExerciseBest[] {
  const byExercise = new Map<string, ExerciseBest & { reps: RecordView | null }>();
  for (const r of records) {
    let e = byExercise.get(r.exerciseId);
    if (!e) {
      e = {
        exerciseId: r.exerciseId,
        exerciseName: r.exerciseName,
        top: null,
        e1rm: null,
        reps: null,
        lastAt: 0,
      };
      byExercise.set(r.exerciseId, e);
    }
    e.lastAt = Math.max(e.lastAt, r.achievedAt);
    if (r.recordType === 'max_weight') e.top = better(e.top, r);
    else if (r.recordType === 'e1rm') e.e1rm = better(e.e1rm, r);
    else if (r.recordType === 'reps_at_weight' && !r.weightKg) e.reps = better(e.reps, r);
  }
  return [...byExercise.values()]
    .map(({ reps, ...e }) => ({ ...e, top: e.top ?? reps }))
    .sort((a, b) => b.lastAt - a.lastAt);
}
