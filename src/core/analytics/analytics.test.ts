import {
  compactNumber,
  currentWeekStreak,
  monthlyBuckets,
  customRange,
  dayKey,
  downsample,
  monthGrid,
  niceTicks,
  rangeFor,
  weekdayInitials,
  weeklyBuckets,
} from './analytics';

const local = (y: number, m: number, d: number, h = 12) => new Date(y, m - 1, d, h).getTime();

describe('ranges', () => {
  const now = local(2026, 10, 31, 15);
  it('7 days includes today and the 6 days before', () => {
    const r = rangeFor('7d', now);
    expect(dayKey(r.from)).toBe('2026-10-25');
    expect(dayKey(r.to)).toBe('2026-10-31');
    expect(new Date(r.to).getHours()).toBe(23);
  });
  it('months, years and all', () => {
    expect(dayKey(rangeFor('6m', now).from)).toBe('2026-04-30');
    expect(dayKey(rangeFor('1y', now).from)).toBe('2025-10-31');
    expect(rangeFor('all', now).from).toBe(0);
  });
  it('custom range accepts days in either order', () => {
    const r = customRange(local(2026, 3, 10), local(2026, 3, 1));
    expect([dayKey(r.from), dayKey(r.to)]).toEqual(['2026-03-01', '2026-03-10']);
  });
});

describe('weeklyBuckets', () => {
  it('sums per week and keeps empty weeks', () => {
    const range = { from: local(2026, 1, 5, 0), to: local(2026, 1, 25, 23) }; // Mon 5 → Sun 25
    const items = [
      { at: local(2026, 1, 5), value: 100 },
      { at: local(2026, 1, 7), value: 50 },
      { at: local(2026, 1, 21), value: 30 },
    ];
    const b = weeklyBuckets(items, range, 1);
    expect(b.map((x) => [dayKey(x.weekStart), x.count, x.total])).toEqual([
      ['2026-01-05', 2, 150],
      ['2026-01-12', 0, 0],
      ['2026-01-19', 1, 30],
    ]);
  });
  it('respects a Sunday week start', () => {
    const b = weeklyBuckets(
      [{ at: local(2026, 1, 4), value: 1 }],
      { from: local(2026, 1, 4, 0), to: local(2026, 1, 10, 23) },
      0,
    );
    expect(dayKey(b[0]!.weekStart)).toBe('2026-01-04');
    expect(b).toHaveLength(1);
  });
  it('"all" starts at the first item', () => {
    const b = weeklyBuckets(
      [{ at: local(2026, 1, 14), value: 1 }],
      { from: 0, to: local(2026, 1, 20, 23) },
      1,
    );
    expect(b.map((x) => dayKey(x.weekStart))).toEqual(['2026-01-12', '2026-01-19']);
    expect(weeklyBuckets([], { from: 0, to: 1 }, 1)).toEqual([]);
  });
});

describe('ticks and labels', () => {
  it('produces clean ticks covering the data', () => {
    expect(niceTicks(0, 97)).toEqual([0, 25, 50, 75, 100]);
    expect(niceTicks(60, 102.5)).toEqual([60, 80, 100, 120]); // ~4 ticks → step 20
    expect(niceTicks(60, 102.5, 6)).toEqual([60, 70, 80, 90, 100, 110]);
    expect(niceTicks(0, 0)).toEqual([0, 0.25, 0.5, 0.75, 1]);
    expect(niceTicks(0, 1, 4, true)).toEqual([0, 1]);
    expect(niceTicks(0, 3, 4, true)).toEqual([0, 1, 2, 3]);
    const t = niceTicks(1234, 18_900);
    expect(t[0]).toBe(0);
    expect(t[t.length - 1]).toBeGreaterThanOrEqual(18_900);
  });
  it('compacts big numbers', () => {
    expect(compactNumber(950)).toBe('950');
    expect(compactNumber(2500)).toBe('2,500');
    expect(compactNumber(12500)).toBe('12.5K');
    expect(compactNumber(2_000_000)).toBe('2M');
  });
});

describe('downsample', () => {
  it('keeps short series untouched and long series bounded with endpoints', () => {
    const short = [
      { x: 1, y: 1 },
      { x: 2, y: 3 },
    ];
    expect(downsample(short, 200)).toEqual(short);
    const long = Array.from({ length: 1000 }, (_, i) => ({
      x: i,
      y: Math.sin(i / 20) * 100 + (i === 500 ? 500 : 0),
    }));
    const d = downsample(long, 100);
    expect(d).toHaveLength(100);
    expect(d[0]).toBe(long[0]);
    expect(d[99]).toBe(long[999]);
    expect(d.some((p) => p.y > 400)).toBe(true); // the spike survives
  });
});

describe('calendar', () => {
  it('builds Monday-first weeks for a month', () => {
    const weeks = monthGrid(local(2026, 2, 15), 1, local(2026, 2, 10)); // Feb 2026 starts on Sunday
    expect(weeks[0]![0]!.key).toBe('2026-01-26');
    expect(weeks[0]![6]!.key).toBe('2026-02-01');
    expect(weeks.flat().filter((d) => d.inMonth)).toHaveLength(28);
    expect(weeks.flat().find((d) => d.isToday)?.key).toBe('2026-02-10');
  });
  it('weekday initials follow the week start', () => {
    expect(weekdayInitials(1).join('')).toBe('MTWTFSS');
    expect(weekdayInitials(0).join('')).toBe('SMTWTFS');
    expect(weekdayInitials(6).join('')).toBe('SSMTWTF');
  });
});

describe('monthlyBuckets', () => {
  it('sums per calendar month including empty months', () => {
    const range = { from: local(2026, 1, 1, 0), to: local(2026, 3, 31, 23) };
    const b = monthlyBuckets(
      [
        { at: local(2026, 1, 5), value: 10 },
        { at: local(2026, 3, 9), value: 5 },
      ],
      range,
    );
    expect(b.map((x) => [dayKey(x.monthStart), x.count, x.total])).toEqual([
      ['2026-01-01', 1, 10],
      ['2026-02-01', 0, 0],
      ['2026-03-01', 1, 5],
    ]);
  });
});

describe('currentWeekStreak', () => {
  const now = local(2026, 3, 18); // Wednesday
  it('counts consecutive weeks ending this week', () => {
    expect(
      currentWeekStreak([local(2026, 3, 16), local(2026, 3, 10), local(2026, 3, 3)], 1, now),
    ).toBe(3);
  });
  it('a week without a workout yet does not break the streak', () => {
    expect(currentWeekStreak([local(2026, 3, 10), local(2026, 3, 3)], 1, now)).toBe(2);
  });
  it('a missed full week resets it', () => {
    expect(currentWeekStreak([local(2026, 3, 16), local(2026, 3, 3)], 1, now)).toBe(1);
    expect(currentWeekStreak([], 1, now)).toBe(0);
  });
});
