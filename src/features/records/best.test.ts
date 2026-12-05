import type { RecordView } from '@/data/repositories/sessionRepository';
import { bestPerExercise } from './best';

let n = 0;
const rec = (p: Partial<RecordView> & Pick<RecordView, 'exerciseId' | 'recordType' | 'value'>) =>
  ({
    id: `r${++n}`,
    exerciseName: p.exerciseId,
    loadType: 'weight_reps',
    weightKg: null,
    reps: null,
    previousValue: null,
    achievedAt: n,
    ...p,
  }) as RecordView;

describe('best per exercise', () => {
  it('keeps the highest of each kind, newest exercise first', () => {
    const list = bestPerExercise([
      rec({ exerciseId: 'bench', recordType: 'max_weight', value: 100, reps: 5 }),
      rec({ exerciseId: 'bench', recordType: 'max_weight', value: 105, reps: 3 }),
      rec({ exerciseId: 'bench', recordType: 'e1rm', value: 118 }),
      rec({ exerciseId: 'bench', recordType: 'session_volume', value: 3000 }),
      rec({ exerciseId: 'squat', recordType: 'max_weight', value: 140, reps: 5 }),
      rec({ exerciseId: 'bench', recordType: 'e1rm', value: 116 }), // older lower value later
    ]);
    expect(list.map((e) => e.exerciseId)).toEqual(['bench', 'squat']);
    expect(list[0]!.top?.value).toBe(105);
    expect(list[0]!.e1rm?.value).toBe(118);
    expect(list[1]!.e1rm).toBeNull();
  });

  it('uses most reps for bodyweight exercises', () => {
    const [pullUp] = bestPerExercise([
      rec({ exerciseId: 'pull-up', recordType: 'reps_at_weight', value: 12, weightKg: 0 }),
      rec({ exerciseId: 'pull-up', recordType: 'reps_at_weight', value: 9, weightKg: 0 }),
    ]);
    expect(pullUp!.top?.value).toBe(12);
  });
});
