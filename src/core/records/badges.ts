/**
 * Achievement badges. Each badge is earned once, on the date its condition first became
 * true; recomputed from history so editing or deleting workouts keeps badges accurate.
 */
import { startOfWeek } from 'date-fns';

import { builtinIds } from '../../lib/deterministicIds';

export type BadgeDefinition = {
  key: string;
  title: string;
  description: string;
  icon: string;
  group: 'consistency' | 'records' | 'strength' | 'volume';
};

export const BADGES: BadgeDefinition[] = [
  {
    key: 'first_workout',
    title: 'First workout',
    description: 'Finish your first workout',
    icon: 'flag',
    group: 'consistency',
  },
  {
    key: 'workouts_10',
    title: '10 workouts',
    description: 'Finish 10 workouts',
    icon: 'barbell',
    group: 'consistency',
  },
  {
    key: 'workouts_50',
    title: '50 workouts',
    description: 'Finish 50 workouts',
    icon: 'barbell',
    group: 'consistency',
  },
  {
    key: 'workouts_100',
    title: '100 workouts',
    description: 'Finish 100 workouts',
    icon: 'barbell',
    group: 'consistency',
  },
  {
    key: 'workouts_250',
    title: '250 workouts',
    description: 'Finish 250 workouts',
    icon: 'barbell',
    group: 'consistency',
  },
  {
    key: 'streak_4',
    title: '4-week streak',
    description: 'Train every week for 4 weeks in a row',
    icon: 'flame',
    group: 'consistency',
  },
  {
    key: 'streak_12',
    title: '12-week streak',
    description: 'Train every week for 12 weeks in a row',
    icon: 'flame',
    group: 'consistency',
  },
  {
    key: 'streak_26',
    title: '26-week streak',
    description: 'Train every week for half a year',
    icon: 'flame',
    group: 'consistency',
  },
  {
    key: 'first_pr',
    title: 'First record',
    description: 'Set your first personal record',
    icon: 'trophy',
    group: 'records',
  },
  {
    key: 'prs_25',
    title: '25 records',
    description: 'Set 25 personal records',
    icon: 'trophy',
    group: 'records',
  },
  {
    key: 'prs_100',
    title: '100 records',
    description: 'Set 100 personal records',
    icon: 'trophy',
    group: 'records',
  },
  {
    key: 'session_10t',
    title: 'Ten-tonne day',
    description: 'Lift 10,000 kg of volume in one workout',
    icon: 'layers',
    group: 'volume',
  },
  {
    key: 'club_bench_100',
    title: '100 kg bench',
    description: 'Bench press 100 kg (220 lb) for a rep',
    icon: 'medal',
    group: 'strength',
  },
  {
    key: 'club_squat_140',
    title: '140 kg squat',
    description: 'Back squat 140 kg (308 lb) for a rep',
    icon: 'medal',
    group: 'strength',
  },
  {
    key: 'club_deadlift_180',
    title: '180 kg deadlift',
    description: 'Deadlift 180 kg (397 lb) for a rep',
    icon: 'medal',
    group: 'strength',
  },
];

export const CLUB_LIFTS: { key: string; exerciseId: string; kg: number }[] = [
  { key: 'club_bench_100', exerciseId: builtinIds.exercise('barbell-bench-press'), kg: 100 },
  { key: 'club_squat_140', exerciseId: builtinIds.exercise('barbell-back-squat'), kg: 140 },
  { key: 'club_deadlift_180', exerciseId: builtinIds.exercise('barbell-deadlift'), kg: 180 },
];

export type BadgeInputs = {
  /** Completed workouts. */
  sessions: { id: string; startedAt: number; totalVolumeKg: number }[];
  /** PR events (any type). */
  records: { sessionId: string; achievedAt: number }[];
  /** Heaviest completed working set per club lift, chronologically: one entry per workout. */
  liftMaxima: { exerciseId: string; sessionId: string; performedAt: number; maxWeightKg: number }[];
  weekStartsOn: 0 | 1 | 6;
};

export type EarnedBadge = { key: string; achievedAt: number; sourceId: string | null };

export function computeBadges(input: BadgeInputs): EarnedBadge[] {
  const earned = new Map<string, EarnedBadge>();
  const award = (key: string, achievedAt: number, sourceId: string | null) => {
    if (!earned.has(key)) earned.set(key, { key, achievedAt, sourceId });
  };
  const sessions = [...input.sessions].sort((a, b) => a.startedAt - b.startedAt);

  const counts: [number, string][] = [
    [1, 'first_workout'],
    [10, 'workouts_10'],
    [50, 'workouts_50'],
    [100, 'workouts_100'],
    [250, 'workouts_250'],
  ];
  sessions.forEach((s, i) => {
    for (const [n, key] of counts) if (i + 1 === n) award(key, s.startedAt, s.id);
    if (s.totalVolumeKg >= 10000) award('session_10t', s.startedAt, s.id);
  });

  // Weekly streaks: consecutive calendar weeks containing at least one workout.
  const weekMs = 7 * 86_400_000;
  let streak = 0;
  let lastWeek: number | null = null;
  for (const s of sessions) {
    const week = startOfWeek(s.startedAt, { weekStartsOn: input.weekStartsOn }).getTime();
    if (lastWeek === null) streak = 1;
    else if (week === lastWeek) continue;
    // Allow for DST shifts: consecutive weeks are 6.9–7.1 days apart.
    else if (Math.abs(week - lastWeek - weekMs) < 3_600_000 * 2) streak += 1;
    else streak = 1;
    lastWeek = week;
    if (streak >= 4) award('streak_4', s.startedAt, s.id);
    if (streak >= 12) award('streak_12', s.startedAt, s.id);
    if (streak >= 26) award('streak_26', s.startedAt, s.id);
  }

  const records = [...input.records].sort((a, b) => a.achievedAt - b.achievedAt);
  records.forEach((r, i) => {
    if (i + 1 === 1) award('first_pr', r.achievedAt, r.sessionId);
    if (i + 1 === 25) award('prs_25', r.achievedAt, r.sessionId);
    if (i + 1 === 100) award('prs_100', r.achievedAt, r.sessionId);
  });

  for (const club of CLUB_LIFTS) {
    const hit = input.liftMaxima
      .filter((m) => m.exerciseId === club.exerciseId && m.maxWeightKg >= club.kg - 1e-6)
      .sort((a, b) => a.performedAt - b.performedAt)[0];
    if (hit) award(club.key, hit.performedAt, hit.sessionId);
  }

  return BADGES.filter((b) => earned.has(b.key)).map((b) => earned.get(b.key)!);
}
