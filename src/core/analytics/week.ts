/**
 * Week overview model: groups a week's workouts by day and totals them. Pure and
 * clock-free (callers pass "today") so it is deterministic in tests.
 */
import { addDays, startOfWeek } from 'date-fns';

import { dayKey } from './analytics';

export type WeekWorkout = {
  startedAt: number;
  durationMs: number;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  recordCount: number;
};

export type WeekTotals = {
  workouts: number;
  activeDays: number;
  volumeKg: number;
  sets: number;
  reps: number;
  durationMs: number;
  records: number;
};

export type WeekDay<T> = { date: number; workouts: T[] };

export type WeekBounds = { start: number; end: number };

/** Start (local midnight) and last millisecond of the week containing `at`. DST-safe. */
export function weekBounds(at: number | Date, weekStartsOn: 0 | 1 | 6): WeekBounds {
  const start = startOfWeek(at, { weekStartsOn }).getTime();
  return { start, end: addDays(start, 7).getTime() - 1 };
}

/** Shifts a week start by whole weeks (calendar-aware, so DST weeks stay aligned). */
export function shiftWeek(start: number, weeks: number, weekStartsOn: 0 | 1 | 6): number {
  return weekBounds(addDays(start, weeks * 7), weekStartsOn).start;
}

/**
 * Reads a `start` route param. Any instant is snapped to the start of its week; missing,
 * invalid or future values fall back to the current week.
 */
export function parseWeekParam(
  param: string | undefined,
  today: number,
  weekStartsOn: 0 | 1 | 6,
): number {
  const current = weekBounds(today, weekStartsOn).start;
  const n = param !== undefined && /^\d{1,15}$/.test(param) ? Number(param) : NaN;
  if (!Number.isFinite(n)) return current;
  const start = weekBounds(n, weekStartsOn).start;
  return start > current ? current : start;
}

export function groupWeekDays<T extends { startedAt: number }>(
  weekStart: number,
  workouts: readonly T[],
): WeekDay<T>[] {
  const days = Array.from({ length: 7 }, (_, i) => ({
    date: addDays(weekStart, i).getTime(),
    workouts: [] as T[],
  }));
  const byKey = new Map(days.map((d) => [dayKey(d.date), d]));
  for (const w of [...workouts].sort((a, b) => a.startedAt - b.startedAt)) {
    byKey.get(dayKey(w.startedAt))?.workouts.push(w);
  }
  return days;
}

export function weekTotals(workouts: readonly WeekWorkout[]): WeekTotals {
  const days = new Set<string>();
  const t: WeekTotals = {
    workouts: workouts.length,
    activeDays: 0,
    volumeKg: 0,
    sets: 0,
    reps: 0,
    durationMs: 0,
    records: 0,
  };
  for (const w of workouts) {
    days.add(dayKey(w.startedAt));
    t.volumeKg += w.totalVolumeKg;
    t.sets += w.totalSets;
    t.reps += w.totalReps;
    t.durationMs += w.durationMs;
    t.records += w.recordCount;
  }
  t.activeDays = days.size;
  return t;
}

/**
 * Relative change vs. the previous week, e.g. "+12%" / "−5%" / "Same". Null when there is
 * nothing to compare against (previous value 0).
 */
export function changeLabel(current: number, previous: number): string | null {
  if (previous <= 0) return null;
  const pct = Math.round(((current - previous) / previous) * 100);
  if (pct === 0) return 'Same';
  return pct > 0 ? `+${pct}%` : `−${Math.abs(pct)}%`;
}
