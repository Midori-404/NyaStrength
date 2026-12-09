/**
 * Finishing forgotten workouts. A workout with no activity (a set completed or edited, an
 * exercise added, a pause or resume, a rename…) for the chosen time is finished automatically.
 * It ends at its last activity, so the idle time never counts towards its duration: a workout
 * at 1:50 when you stopped, finished after 30 idle minutes, is saved as 1:50.
 *
 * Paused workouts are left alone: pausing says you are coming back.
 */
export const IDLE_FINISH_CHOICES = [null, 15, 30, 45, 60, 90, 120] as const;

export type IdleCandidate = { status: string; lastActivityAt: number };

/** When the workout would be finished (null: never, because it is off or the workout paused). */
export function idleFinishAt(s: IdleCandidate, minutes: number | null): number | null {
  if (minutes === null || s.status !== 'active') return null;
  return s.lastActivityAt + minutes * 60_000;
}

export function isIdleTooLong(s: IdleCandidate, minutes: number | null, now: number): boolean {
  const at = idleFinishAt(s, minutes);
  return at !== null && now >= at;
}

/** "Off", "15 min", "1 h", "1 h 30 min". */
export function idleLabel(minutes: number | null): string {
  if (minutes === null) return 'Off';
  const h = Math.floor(minutes / 60);
  const m = minutes % 60;
  if (h === 0) return `${m} min`;
  return m ? `${h} h ${m} min` : `${h} h`;
}
