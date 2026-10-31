import {
  changeLabel,
  groupWeekDays,
  parseWeekParam,
  shiftWeek,
  weekBounds,
  weekTotals,
  type WeekWorkout,
} from './week';

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();

const workout = (startedAt: number, over: Partial<WeekWorkout> = {}): WeekWorkout => ({
  startedAt,
  durationMs: 3_600_000,
  totalVolumeKg: 1000,
  totalSets: 10,
  totalReps: 50,
  recordCount: 0,
  ...over,
});

describe('week bounds', () => {
  it('snaps to the configured first day of the week', () => {
    // Wednesday 29 October 2026.
    const wed = at(2026, 10, 29, 15, 30);
    expect(weekBounds(wed, 1).start).toBe(at(2026, 10, 26)); // Monday
    expect(weekBounds(wed, 0).start).toBe(at(2026, 10, 25)); // Sunday
    expect(weekBounds(wed, 6).start).toBe(at(2026, 10, 24)); // Saturday
    expect(weekBounds(wed, 1).end).toBe(at(2026, 11, 2) - 1);
  });

  it('shifts by calendar weeks', () => {
    const start = at(2026, 10, 26);
    expect(shiftWeek(start, -1, 1)).toBe(at(2026, 10, 19));
    expect(shiftWeek(start, 1, 1)).toBe(at(2026, 11, 2));
    expect(shiftWeek(start, -52, 1)).toBe(at(2025, 10, 27));
  });
});

describe('parseWeekParam', () => {
  const today = at(2026, 10, 31, 12);
  const current = at(2026, 10, 26);

  it.each([undefined, '', 'abc', '-5', '1e12', '12.5'])('falls back to this week for %p', (p) => {
    expect(parseWeekParam(p, today, 1)).toBe(current);
  });

  it('snaps any instant to its week start', () => {
    expect(parseWeekParam(String(at(2026, 10, 15, 18)), today, 1)).toBe(at(2026, 10, 12));
  });

  it('never opens a future week', () => {
    expect(parseWeekParam(String(at(2026, 12, 1)), today, 1)).toBe(current);
  });
});

describe('groupWeekDays', () => {
  it('puts workouts on their local day, oldest first, and ignores other weeks', () => {
    const start = at(2026, 10, 26);
    const days = groupWeekDays(start, [
      workout(at(2026, 10, 28, 18)),
      workout(at(2026, 10, 28, 7)),
      workout(at(2026, 11, 1, 23, 59)),
      workout(at(2026, 11, 2, 0, 0)), // next week
      workout(at(2026, 10, 25, 23, 59)), // previous week
    ]);
    expect(days).toHaveLength(7);
    expect(days.map((d) => d.workouts.length)).toEqual([0, 0, 2, 0, 0, 0, 1]);
    expect(days[2]!.workouts.map((w) => new Date(w.startedAt).getHours())).toEqual([7, 18]);
    expect(days[6]!.date).toBe(at(2026, 11, 1));
  });
});

describe('weekTotals', () => {
  it('sums the week and counts distinct training days', () => {
    const t = weekTotals([
      workout(at(2026, 10, 26, 8), { recordCount: 2 }),
      workout(at(2026, 10, 26, 18), { totalVolumeKg: 500, totalSets: 4, totalReps: 20 }),
      workout(at(2026, 10, 29, 8), { durationMs: 1_800_000 }),
    ]);
    expect(t).toEqual({
      workouts: 3,
      activeDays: 2,
      volumeKg: 2500,
      sets: 24,
      reps: 120,
      durationMs: 9_000_000,
      records: 2,
    });
    expect(weekTotals([])).toMatchObject({ workouts: 0, activeDays: 0, volumeKg: 0 });
  });
});

describe('changeLabel', () => {
  it('describes the change vs last week', () => {
    expect(changeLabel(1200, 1000)).toBe('+20%');
    expect(changeLabel(950, 1000)).toBe('−5%');
    expect(changeLabel(1001, 1000)).toBe('Same');
    expect(changeLabel(0, 1000)).toBe('−100%');
    expect(changeLabel(1000, 0)).toBeNull();
  });
});
