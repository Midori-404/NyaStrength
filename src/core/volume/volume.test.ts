import {
  effectiveLoadKg,
  exerciseTotals,
  sessionTotals,
  setVolumeKg,
  type VolumeSet,
} from './volume';

const set = (
  weightKg: number | null,
  reps: number | null,
  extra: Partial<VolumeSet> = {},
): VolumeSet => ({
  setType: 'working',
  isCompleted: true,
  weightKg,
  reps,
  ...extra,
});

describe('volume', () => {
  it('sums weight × reps per set (different weights per set)', () => {
    // 100×5 + 90×8 + 80×10 = 500 + 720 + 800 = 2020
    const t = exerciseTotals([set(100, 5), set(90, 8), set(80, 10)], 'weight_reps');
    expect(t).toEqual({ volumeKg: 2020, sets: 3, reps: 23 });
  });

  it('is NOT average weight × total reps', () => {
    const t = exerciseTotals([set(100, 1), set(50, 10)], 'weight_reps');
    expect(t.volumeKg).toBe(600); // 100 + 500; the wrong formula gives 75 × 11 = 825
  });

  it('ignores warm-ups and incomplete sets', () => {
    const t = exerciseTotals(
      [set(60, 10, { setType: 'warmup' }), set(100, 5, { isCompleted: false }), set(100, 5)],
      'weight_reps',
    );
    expect(t).toEqual({ volumeKg: 500, sets: 1, reps: 5 });
  });

  it('counts drop sets and failure sets', () => {
    const t = exerciseTotals(
      [set(100, 8), set(80, 6, { setType: 'dropset' }), set(60, 4, { setType: 'failure' })],
      'weight_reps',
    );
    expect(t).toEqual({ volumeKg: 800 + 480 + 240, sets: 3, reps: 18 });
  });

  it('handles bodyweight load types', () => {
    expect(effectiveLoadKg('bodyweight_reps', null, 80)).toBe(80);
    expect(effectiveLoadKg('bodyweight_reps', null, null)).toBe(0);
    expect(effectiveLoadKg('weighted_bodyweight', 20, 80)).toBe(100);
    expect(effectiveLoadKg('weighted_bodyweight', 20, null)).toBe(20);
    expect(effectiveLoadKg('assisted_bodyweight', 30, 80)).toBe(50);
    expect(effectiveLoadKg('assisted_bodyweight', 100, 80)).toBe(0);
    expect(effectiveLoadKg('assisted_bodyweight', 30, null)).toBe(0);
    expect(setVolumeKg(set(null, 10), 'bodyweight_reps', 75)).toBe(750);
  });

  it('gives duration exercises zero volume and zero reps but counts the set', () => {
    expect(exerciseTotals([set(null, null)], 'duration')).toEqual({
      volumeKg: 0,
      sets: 1,
      reps: 0,
    });
  });

  it('treats missing values as zero rather than NaN', () => {
    expect(exerciseTotals([set(null, 5), set(100, null)], 'weight_reps')).toEqual({
      volumeKg: 0,
      sets: 2,
      reps: 5,
    });
  });

  it('sums a whole session', () => {
    const totals = sessionTotals(
      [
        { loadType: 'weight_reps', sets: [set(100, 5), set(100, 5)] },
        { loadType: 'bodyweight_reps', sets: [set(null, 10)] },
      ],
      80,
    );
    expect(totals).toEqual({ volumeKg: 1000 + 800, sets: 3, reps: 20 });
  });
});
