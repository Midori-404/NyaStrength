/**
 * Date ranges, time bucketing, axis ticks and downsampling for charts.
 * All functions are pure and work in local time (calendar days and weeks as the user sees them).
 */
import {
  addDays,
  addMonths,
  addWeeks,
  endOfDay,
  format,
  startOfDay,
  startOfMonth,
  startOfWeek,
  subDays,
  subMonths,
  subYears,
} from 'date-fns';

export const RANGE_KEYS = ['7d', '30d', '90d', '6m', '1y', 'all', 'custom'] as const;
export type RangeKey = (typeof RANGE_KEYS)[number];
/** The ranges offered as chips (7 days and 6 months stay valid, e.g. in saved choices). */
export const SHOWN_RANGE_KEYS: readonly RangeKey[] = ['30d', '90d', '1y', 'all', 'custom'];
export const RANGE_LABELS: Record<RangeKey, string> = {
  '7d': '7D',
  '30d': '1M',
  '90d': '3M',
  '6m': '6M',
  '1y': '1Y',
  all: 'All',
  custom: 'Custom',
};

export type DateRange = { from: number; to: number };

/** Inclusive range ending today. "all" starts at 0. */
export function rangeFor(key: Exclude<RangeKey, 'custom'>, now: number): DateRange {
  const to = endOfDay(now).getTime();
  const today = startOfDay(now);
  switch (key) {
    case '7d':
      return { from: subDays(today, 6).getTime(), to };
    case '30d':
      return { from: subDays(today, 29).getTime(), to };
    case '90d':
      return { from: subDays(today, 89).getTime(), to };
    case '6m':
      return { from: subMonths(today, 6).getTime(), to };
    case '1y':
      return { from: subYears(today, 1).getTime(), to };
    case 'all':
      return { from: 0, to };
  }
}

/** Custom range from two picked days (any order), whole days inclusive. */
export function customRange(a: number, b: number): DateRange {
  const [x, y] = a <= b ? [a, b] : [b, a];
  return { from: startOfDay(x).getTime(), to: endOfDay(y).getTime() };
}

export function dayKey(t: number): string {
  return format(t, 'yyyy-MM-dd');
}

export type WeekBucket = { weekStart: number; count: number; total: number };

/**
 * Groups values into calendar weeks covering [from, to] — including EMPTY weeks, so gaps in
 * training show as zero columns instead of disappearing.
 */
export function weeklyBuckets(
  items: readonly { at: number; value: number }[],
  range: DateRange,
  weekStartsOn: 0 | 1 | 6,
): WeekBucket[] {
  if (items.length === 0 && range.from === 0) return [];
  const first = range.from === 0 ? Math.min(...items.map((i) => i.at)) : range.from;
  const buckets: WeekBucket[] = [];
  const index = new Map<number, WeekBucket>();
  for (let w = startOfWeek(first, { weekStartsOn }); w.getTime() <= range.to; w = addWeeks(w, 1)) {
    const b = { weekStart: w.getTime(), count: 0, total: 0 };
    buckets.push(b);
    index.set(b.weekStart, b);
  }
  for (const item of items) {
    const b = index.get(startOfWeek(item.at, { weekStartsOn }).getTime());
    if (b) {
      b.count += 1;
      b.total += item.value;
    }
  }
  return buckets;
}

export type MonthBucket = { monthStart: number; count: number; total: number };

/** Like weeklyBuckets, by calendar month (used when a range has too many weeks to read). */
export function monthlyBuckets(
  items: readonly { at: number; value: number }[],
  range: DateRange,
): MonthBucket[] {
  if (items.length === 0 && range.from === 0) return [];
  const first = range.from === 0 ? Math.min(...items.map((i) => i.at)) : range.from;
  const buckets: MonthBucket[] = [];
  const index = new Map<number, MonthBucket>();
  for (let m = startOfMonth(first); m.getTime() <= range.to; m = addMonths(m, 1)) {
    const b = { monthStart: m.getTime(), count: 0, total: 0 };
    buckets.push(b);
    index.set(b.monthStart, b);
  }
  for (const item of items) {
    const b = index.get(startOfMonth(item.at).getTime());
    if (b) {
      b.count += 1;
      b.total += item.value;
    }
  }
  return buckets;
}

/**
 * Consecutive calendar weeks with at least one workout, ending this week — or last week if
 * there is no workout yet this week (the streak is still alive until the week is over).
 */
export function currentWeekStreak(
  startedAt: readonly number[],
  weekStartsOn: 0 | 1 | 6,
  now: number,
): number {
  const weeks = new Set(startedAt.map((t) => startOfWeek(t, { weekStartsOn }).getTime()));
  let cursor = startOfWeek(now, { weekStartsOn });
  if (!weeks.has(cursor.getTime())) cursor = addWeeks(cursor, -1);
  let streak = 0;
  while (weeks.has(cursor.getTime())) {
    streak += 1;
    cursor = addWeeks(cursor, -1);
  }
  return streak;
}

/** "Nice" axis ticks (1, 2, 2.5, 5 × 10ⁿ steps) covering [min, max], always including 0 when min ≥ 0. */
export function niceTicks(min: number, max: number, target = 4, integer = false): number[] {
  if (!Number.isFinite(min) || !Number.isFinite(max)) return [0];
  let lo = Math.min(min, max);
  let hi = Math.max(min, max);
  if (lo >= 0 && lo / (hi || 1) < 0.5) lo = 0; // anchor near-zero ranges at zero
  if (hi === lo) {
    hi = lo === 0 ? 1 : lo * 1.1;
    lo = lo === 0 ? 0 : lo * 0.9;
  }
  const rough = (hi - lo) / target;
  const pow = 10 ** Math.floor(Math.log10(rough));
  let step = [1, 2, 2.5, 5, 10].map((m) => m * pow).find((s) => s >= rough) ?? 10 * pow;
  // Counts (workouts, reps) never get fractional ticks.
  if (integer) step = Math.max(1, Math.ceil(step));
  const start = Math.floor(lo / step) * step;
  const ticks: number[] = [];
  for (let v = start; v <= hi + step * 0.5 && ticks.length < 12; v += step) {
    ticks.push(Math.round(v * 1e6) / 1e6);
  }
  if (ticks[ticks.length - 1]! < hi)
    ticks.push(Math.round((ticks[ticks.length - 1]! + step) * 1e6) / 1e6);
  return ticks;
}

/** Compact axis label: 950 → "950", 12500 → "12.5K", 2000000 → "2M". */
export function compactNumber(v: number): string {
  const abs = Math.abs(v);
  const fmt = (n: number) => (Math.round(n * 10) / 10).toString();
  if (abs >= 1_000_000) return `${fmt(v / 1_000_000)}M`;
  if (abs >= 10_000) return `${fmt(v / 1000)}K`;
  return (Math.round(v * 10) / 10).toLocaleString('en-US');
}

/**
 * Largest-Triangle-Three-Buckets downsampling: keeps the visual shape of a long series with
 * at most `threshold` points (first and last always kept).
 */
export function downsample<T extends { x: number; y: number }>(
  data: readonly T[],
  threshold = 200,
): T[] {
  if (threshold >= data.length || threshold < 3) return [...data];
  const sampled: T[] = [data[0]!];
  const every = (data.length - 2) / (threshold - 2);
  let a = 0;
  for (let i = 0; i < threshold - 2; i++) {
    const avgStart = Math.floor((i + 1) * every) + 1;
    const avgEnd = Math.min(Math.floor((i + 2) * every) + 1, data.length);
    let avgX = 0;
    let avgY = 0;
    for (let j = avgStart; j < avgEnd; j++) {
      avgX += data[j]!.x;
      avgY += data[j]!.y;
    }
    const n = Math.max(1, avgEnd - avgStart);
    avgX /= n;
    avgY /= n;
    const rangeStart = Math.floor(i * every) + 1;
    const rangeEnd = Math.floor((i + 1) * every) + 1;
    let maxArea = -1;
    let next = rangeStart;
    for (let j = rangeStart; j < rangeEnd; j++) {
      const area = Math.abs(
        (data[a]!.x - avgX) * (data[j]!.y - data[a]!.y) -
          (data[a]!.x - data[j]!.x) * (avgY - data[a]!.y),
      );
      if (area > maxArea) {
        maxArea = area;
        next = j;
      }
    }
    sampled.push(data[next]!);
    a = next;
  }
  sampled.push(data[data.length - 1]!);
  return sampled;
}

export type CalendarDay = { date: number; key: string; inMonth: boolean; isToday: boolean };

/** Weeks (rows of 7 days) covering the month of `month`, starting on `weekStartsOn`. */
export function monthGrid(month: number, weekStartsOn: 0 | 1 | 6, now: number): CalendarDay[][] {
  const first = startOfMonth(month);
  const nextMonth = addMonths(first, 1);
  const todayKey = dayKey(now);
  const weeks: CalendarDay[][] = [];
  for (let d = startOfWeek(first, { weekStartsOn }); d < nextMonth;) {
    const week: CalendarDay[] = [];
    for (let i = 0; i < 7; i++) {
      const key = dayKey(d.getTime());
      week.push({
        date: d.getTime(),
        key,
        inMonth: d.getMonth() === first.getMonth(),
        isToday: key === todayKey,
      });
      d = addDays(d, 1);
    }
    weeks.push(week);
  }
  return weeks;
}

/** Weekday initials in display order, e.g. ['M','T','W','T','F','S','S']. */
export function weekdayInitials(weekStartsOn: 0 | 1 | 6): string[] {
  const names = ['S', 'M', 'T', 'W', 'T', 'F', 'S'];
  return Array.from({ length: 7 }, (_, i) => names[(weekStartsOn + i) % 7]!);
}
