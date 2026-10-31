import {
  afterSetCompleted,
  blockKind,
  blocksOf,
  elapsedMs,
  formatDurationLong,
  normaliseGroups,
  formatElapsed,
  resumePatch,
  suggestedValues,
  supersetLabels,
  type FlowExercise,
} from './session';

const T0 = 1_000_000;

describe('session clock', () => {
  it('excludes paused time, including an ongoing pause', () => {
    const s = { startedAt: T0, endedAt: null, pausedAt: null, totalPausedMs: 0 };
    expect(elapsedMs(s, T0 + 60_000)).toBe(60_000);
    const paused = { ...s, pausedAt: T0 + 60_000 };
    expect(elapsedMs(paused, T0 + 600_000)).toBe(60_000);
    const resumed = { ...paused, ...resumePatch(paused, T0 + 120_000) };
    expect(resumed).toMatchObject({ pausedAt: null, totalPausedMs: 60_000 });
    expect(elapsedMs(resumed, T0 + 180_000)).toBe(120_000);
    const finished = { ...resumed, endedAt: T0 + 300_000 };
    expect(elapsedMs(finished, T0 + 9_999_999)).toBe(240_000);
  });

  it('formats elapsed and long durations', () => {
    expect(formatElapsed(0)).toBe('0:00');
    expect(formatElapsed(754_000)).toBe('12:34');
    expect(formatElapsed(3_723_000)).toBe('1:02:03');
    expect(formatDurationLong(30_000)).toBe('< 1 min');
    expect(formatDurationLong(42 * 60_000)).toBe('42 min');
    expect(formatDurationLong(65 * 60_000)).toBe('1 h 05 min');
  });
});

function ex(
  id: string,
  sets: number,
  opts: Partial<Omit<FlowExercise, 'sets'>> & { done?: number } = {},
): FlowExercise {
  return {
    id,
    supersetGroupId: opts.supersetGroupId ?? null,
    skipped: opts.skipped ?? false,
    restSeconds: opts.restSeconds ?? 90,
    sets: Array.from({ length: sets }, (_, i) => ({
      id: `${id}${i + 1}`,
      isCompleted: i < (opts.done ?? 0),
    })),
  };
}

describe('blocks and labels', () => {
  it('groups contiguous superset members only', () => {
    const list = [
      ex('a', 1),
      ex('b', 1, { supersetGroupId: 'g' }),
      ex('c', 1, { supersetGroupId: 'g' }),
      ex('d', 1),
      ex('e', 1, { supersetGroupId: 'g' }), // same id but not contiguous → separate block
    ];
    expect(blocksOf(list).map((b) => b.map((e) => e.id))).toEqual([
      ['a'],
      ['b', 'c'],
      ['d'],
      ['e'],
    ]);
    const labels = supersetLabels(list);
    expect(labels.get('b')).toEqual({ letter: 'A', index: 0, size: 2 });
    expect(labels.get('c')).toEqual({ letter: 'A', index: 1, size: 2 });
    expect(labels.has('a')).toBe(false);
    expect(labels.has('e')).toBe(false);
  });

  it('names block kinds', () => {
    expect([1, 2, 3, 4, 6].map(blockKind)).toEqual([
      'straight',
      'superset',
      'triset',
      'giant',
      'giant',
    ]);
  });
});

describe('afterSetCompleted', () => {
  it('straight sets: rest after each set and move to the next set', () => {
    const list = [ex('a', 3, { restSeconds: 120 }), ex('b', 2)];
    expect(afterSetCompleted(list, 'a1')).toEqual({
      startRest: true,
      restSeconds: 120,
      nextSetId: 'a2',
    });
  });

  it('moves to the next exercise after the last set', () => {
    const list = [ex('a', 2, { done: 1 }), ex('b', 2)];
    expect(afterSetCompleted(list, 'a2')).toEqual({
      startRest: true,
      restSeconds: 90,
      nextSetId: 'b1',
    });
  });

  it('superset: no rest between members, rest after the round', () => {
    const g = { supersetGroupId: 'g' };
    const list = [ex('a', 3, { ...g, restSeconds: 30 }), ex('b', 3, { ...g, restSeconds: 75 })];
    expect(afterSetCompleted(list, 'a1')).toEqual({
      startRest: false,
      restSeconds: 75,
      nextSetId: 'b1',
    });
    const afterA1 = [ex('a', 3, { ...g, done: 1 }), ex('b', 3, { ...g, restSeconds: 75 })];
    expect(afterSetCompleted(afterA1, 'b1')).toEqual({
      startRest: true,
      restSeconds: 75,
      nextSetId: 'a2',
    });
  });

  it('tri-set with uneven set counts', () => {
    const g = { supersetGroupId: 'g' };
    const list = [ex('a', 2, g), ex('b', 1, g), ex('c', 2, g)];
    // Round 1: a1 b1 c1 | Round 2: a2 c2
    expect(afterSetCompleted(list, 'a1').nextSetId).toBe('b1');
    expect(afterSetCompleted(list, 'b1')).toMatchObject({ startRest: false, nextSetId: 'c1' });
    const r1done = [ex('a', 2, { ...g, done: 1 }), ex('b', 1, { ...g, done: 1 }), ex('c', 2, g)];
    expect(afterSetCompleted(r1done, 'c1')).toMatchObject({ startRest: true, nextSetId: 'a2' });
    const almost = [
      ex('a', 2, { ...g, done: 2 }),
      ex('b', 1, { ...g, done: 1 }),
      ex('c', 2, { ...g, done: 1 }),
    ];
    expect(afterSetCompleted(almost, 'c2')).toEqual({
      startRest: false,
      restSeconds: 90,
      nextSetId: null,
    });
  });

  it('passes over skipped exercises', () => {
    const list = [ex('a', 1), ex('b', 2, { skipped: true }), ex('c', 1)];
    expect(afterSetCompleted(list, 'a1').nextSetId).toBe('c1');
  });

  it('goes back to an earlier incomplete set when later ones are done', () => {
    const list = [ex('a', 3, { done: 0 }), ex('b', 1)];
    // completing a3 first (out of order) → next is a1
    expect(afterSetCompleted(list, 'a3').nextSetId).toBe('a1');
  });

  it('does not start rest when the workout is finished', () => {
    const list = [ex('a', 2, { done: 1 })];
    expect(afterSetCompleted(list, 'a2')).toEqual({
      startRest: false,
      restSeconds: 90,
      nextSetId: null,
    });
  });

  it('returns a neutral decision for unknown sets', () => {
    expect(afterSetCompleted([ex('a', 1)], 'zzz')).toEqual({
      startRest: false,
      restSeconds: null,
      nextSetId: null,
    });
  });
});

describe('suggestedValues', () => {
  const noTargets = { targetWeightKg: null, targetRepsMin: null, targetRepsMax: null };
  const prev = [
    { weightKg: 80, reps: 8, durationSeconds: null },
    { weightKg: 80, reps: 7, durationSeconds: null },
  ];

  it('uses the same set from the previous session first', () => {
    expect(
      suggestedValues(1, prev, { targetWeightKg: 85, targetRepsMin: 6, targetRepsMax: 8 }),
    ).toEqual({
      weightKg: 80,
      reps: 7,
      durationSeconds: null,
    });
  });

  it('falls back to routine targets, then the last previous weight', () => {
    expect(
      suggestedValues(2, prev, { targetWeightKg: null, targetRepsMin: 8, targetRepsMax: 12 }),
    ).toEqual({
      weightKg: 80,
      reps: 8,
      durationSeconds: null,
    });
    expect(
      suggestedValues(0, [], { targetWeightKg: 60, targetRepsMin: null, targetRepsMax: 10 }),
    ).toEqual({
      weightKg: 60,
      reps: 10,
      durationSeconds: null,
    });
    expect(suggestedValues(0, [], noTargets)).toEqual({
      weightKg: null,
      reps: null,
      durationSeconds: null,
    });
  });
});

describe('normaliseGroups', () => {
  const e = (id: string, g: string | null) => ({ id, supersetGroupId: g });
  it('keeps contiguous groups of 2+', () => {
    expect(normaliseGroups([e('a', 'g'), e('b', 'g'), e('c', null)])).toEqual(['g', 'g', null]);
  });
  it('ungroups single members and later separated runs', () => {
    expect(
      normaliseGroups([e('a', 'g'), e('b', null), e('c', 'g'), e('d', 'g'), e('x', 'h')]),
    ).toEqual([null, null, 'g', 'g', null]);
    expect(
      normaliseGroups([e('a', 'g'), e('b', 'g'), e('c', null), e('d', 'g'), e('e', 'g')]),
    ).toEqual(['g', 'g', null, null, null]);
  });
});
