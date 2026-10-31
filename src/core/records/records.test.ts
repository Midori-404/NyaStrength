import { detectRecords, type Performance, type PerformanceSet } from './records';

let seq = 0;
const set = (
  weightKg: number | null,
  reps: number | null,
  extra: Partial<PerformanceSet> = {},
): PerformanceSet => ({
  id: `set${++seq}`,
  setType: 'working',
  weightKg,
  reps,
  isCompleted: true,
  ...extra,
});
const day = (n: number) => Date.UTC(2026, 0, n);
const perf = (
  n: number,
  sets: PerformanceSet[],
  bodyweightKg: number | null = null,
): Performance => ({
  sessionId: `s${n}`,
  sessionExerciseId: `se${n}`,
  performedAt: day(n),
  bodyweightKg,
  sets,
});
const types = (events: ReturnType<typeof detectRecords>, sessionId: string) =>
  events
    .filter((e) => e.sessionId === sessionId)
    .map((e) => e.recordType)
    .sort();

describe('PR detection', () => {
  it('the first workout is a baseline: no PRs', () => {
    expect(detectRecords([perf(1, [set(100, 5), set(100, 5)])], 'weight_reps')).toEqual([]);
  });

  it('detects a heavier weight with previous value and date', () => {
    const events = detectRecords([perf(1, [set(100, 5)]), perf(2, [set(105, 3)])], 'weight_reps');
    const pr = events.find((e) => e.recordType === 'max_weight')!;
    expect(pr).toMatchObject({
      sessionId: 's2',
      value: 105,
      reps: 3,
      previousValue: 100,
      achievedAt: day(2),
    });
  });

  it('does NOT call an equal weight a PR, nor every heavier set within the same workout', () => {
    const events = detectRecords(
      [
        perf(1, [set(100, 5)]),
        perf(2, [set(100, 5)]),
        perf(3, [set(102.5, 2), set(105, 1), set(107.5, 1)]),
      ],
      'weight_reps',
    );
    expect(types(events, 's2')).toEqual([]);
    const weightPrs = events.filter((e) => e.recordType === 'max_weight');
    expect(weightPrs).toHaveLength(1); // one per workout, the best set
    expect(weightPrs[0]).toMatchObject({ sessionId: 's3', value: 107.5, previousValue: 100 });
  });

  it('ignores warm-ups, incomplete sets and zero-rep sets', () => {
    const events = detectRecords(
      [
        perf(1, [set(100, 5)]),
        perf(2, [
          set(120, 5, { setType: 'warmup' }),
          set(130, 5, { isCompleted: false }),
          set(140, 0),
          set(90, 5),
        ]),
      ],
      'weight_reps',
    );
    expect(types(events, 's2')).toEqual([]);
  });

  it('estimated 1RM PR from more reps at a lighter weight', () => {
    // 100×5 → e1RM 116.7 ; 95×8 → e1RM 120.3 (PR) but weight is lower (no weight PR)
    const events = detectRecords([perf(1, [set(100, 5)]), perf(2, [set(95, 8)])], 'weight_reps');
    // Also more reps at ≥95 kg than ever (8 > 5) and more volume (760 > 500); no weight PR.
    expect(types(events, 's2')).toEqual(['e1rm', 'reps_at_weight', 'session_volume']);
    const e1rm = events.find((e) => e.recordType === 'e1rm')!;
    expect(e1rm.value).toBeCloseTo(120.333, 2);
    expect(e1rm.previousValue).toBeCloseTo(116.667, 2);
  });

  it('ignores sets above 12 reps for e1RM', () => {
    const events = detectRecords([perf(1, [set(100, 5)]), perf(2, [set(80, 20)])], 'weight_reps');
    expect(types(events, 's2')).not.toContain('e1rm');
  });

  it('reps at weight: more reps at the same or a heavier weight than ever before', () => {
    const events = detectRecords(
      [perf(1, [set(100, 5), set(80, 8)]), perf(2, [set(80, 10)]), perf(3, [set(90, 6)])],
      'weight_reps',
    );
    expect(
      events.find((e) => e.sessionId === 's2' && e.recordType === 'reps_at_weight'),
    ).toMatchObject({
      value: 10,
      weightKg: 80,
      previousValue: 8,
    });
    // 90×6: at ≥90 kg the best was 100×5 → 6 > 5 → PR
    expect(
      events.find((e) => e.sessionId === 's3' && e.recordType === 'reps_at_weight'),
    ).toMatchObject({
      value: 6,
      weightKg: 90,
      previousValue: 5,
    });
  });

  it('reps at weight is NOT awarded when a heavier weight was already done for more reps', () => {
    // Earlier 100×8. Now 90×7: at ≥90 kg the best is 8 reps → not a PR.
    const events = detectRecords([perf(1, [set(100, 8)]), perf(2, [set(90, 7)])], 'weight_reps');
    expect(types(events, 's2')).toEqual([]);
  });

  it('a brand-new heaviest weight is a weight PR, not also a reps PR', () => {
    const events = detectRecords([perf(1, [set(100, 5)]), perf(2, [set(110, 3)])], 'weight_reps');
    // 110×3: weight PR and e1RM PR (121 > 116.7), but no reps PR for the same set; volume 330 < 500.
    expect(types(events, 's2')).toEqual(['e1rm', 'max_weight']);
  });

  it('session volume PR compares whole-workout volume for the exercise', () => {
    const events = detectRecords(
      [
        perf(1, [set(100, 5), set(100, 5)]),
        perf(2, [set(80, 10), set(80, 10)]),
        perf(3, [set(80, 5)]),
      ],
      'weight_reps',
    );
    expect(
      events.find((e) => e.sessionId === 's2' && e.recordType === 'session_volume'),
    ).toMatchObject({
      value: 1600,
      previousValue: 1000,
    });
    expect(types(events, 's3')).toEqual([]);
  });

  it('PRs are measured against all history, not just the previous workout', () => {
    const events = detectRecords(
      [perf(1, [set(120, 1)]), perf(2, [set(100, 1)]), perf(3, [set(110, 1)])],
      'weight_reps',
    );
    expect(types(events, 's3')).toEqual([]); // 110 < 120 from day 1
  });

  it('history order does not matter', () => {
    const history = [perf(3, [set(110, 3)]), perf(1, [set(100, 5)]), perf(2, [set(105, 3)])];
    const events = detectRecords(history, 'weight_reps');
    expect(events.filter((e) => e.recordType === 'max_weight').map((e) => e.sessionId)).toEqual([
      's2',
      's3',
    ]);
  });

  it('float noise never creates a PR', () => {
    const events = detectRecords(
      [perf(1, [set(102.05828325, 5)]), perf(2, [set(102.05828325000001, 5)])],
      'weight_reps',
    );
    expect(events).toEqual([]);
  });

  it('bodyweight exercises only get rep records', () => {
    const events = detectRecords(
      [perf(1, [set(null, 10)]), perf(2, [set(null, 12), set(null, 11)])],
      'bodyweight_reps',
    );
    expect(events).toHaveLength(1);
    expect(events[0]).toMatchObject({ recordType: 'reps_at_weight', value: 12, previousValue: 10 });
  });

  it('weighted bodyweight tracks the added weight', () => {
    const events = detectRecords(
      [perf(1, [set(10, 5)]), perf(2, [set(20, 5)])],
      'weighted_bodyweight',
    );
    expect(events.find((e) => e.recordType === 'max_weight')).toMatchObject({
      value: 20,
      previousValue: 10,
    });
  });

  it('timed exercises have no PRs', () => {
    expect(
      detectRecords([perf(1, [set(null, null)]), perf(2, [set(null, null)])], 'duration'),
    ).toEqual([]);
  });

  it('workouts with no qualifying sets neither break nor set the baseline', () => {
    const events = detectRecords(
      [
        perf(1, [set(100, 5, { setType: 'warmup' })]),
        perf(2, [set(100, 5)]),
        perf(3, [set(105, 5)]),
      ],
      'weight_reps',
    );
    expect(types(events, 's2')).toEqual([]); // s2 is the real baseline
    expect(types(events, 's3')).toContain('max_weight');
  });
});
