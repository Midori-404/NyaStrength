/**
 * Rest timer as a pure state machine.
 *
 * The timer stores an ABSOLUTE end time (endsAt) instead of counting down with an interval,
 * so it stays correct when the app is backgrounded, suspended by the OS, killed or the device
 * restarts: remaining = endsAt − now. The persisted state is validated with zod on load.
 */
import { z } from 'zod';

export const REST_PRESETS_SECONDS = [30, 60, 90, 120, 180] as const;
export const MAX_REST_SECONDS = 60 * 60;

export const restTimerStateSchema = z.discriminatedUnion('status', [
  z.object({ status: z.literal('idle') }),
  z.object({
    status: z.literal('running'),
    startedAt: z.number(),
    endsAt: z.number(),
    durationMs: z.number().nonnegative(),
  }),
  z.object({
    status: z.literal('paused'),
    remainingMs: z.number().nonnegative(),
    durationMs: z.number().nonnegative(),
  }),
]);
export type RestTimerState = z.infer<typeof restTimerStateSchema>;

export const IDLE: RestTimerState = { status: 'idle' };

const clampSeconds = (s: number) => Math.min(MAX_REST_SECONDS, Math.max(0, Math.round(s)));

export function startTimer(seconds: number, now: number): RestTimerState {
  const ms = clampSeconds(seconds) * 1000;
  if (ms === 0) return IDLE;
  return { status: 'running', startedAt: now, endsAt: now + ms, durationMs: ms };
}

export function remainingMs(state: RestTimerState, now: number): number {
  switch (state.status) {
    case 'idle':
      return 0;
    case 'running':
      return Math.max(0, state.endsAt - now);
    case 'paused':
      return state.remainingMs;
  }
}

/** True when a running timer has reached zero (the moment to alert). */
export function isExpired(state: RestTimerState, now: number): boolean {
  return state.status === 'running' && now >= state.endsAt;
}

/** 0 → just started, 1 → finished. */
export function progress(state: RestTimerState, now: number): number {
  if (state.status === 'idle' || state.durationMs <= 0) return 0;
  return Math.min(1, Math.max(0, 1 - remainingMs(state, now) / state.durationMs));
}

/** Adds (or with a negative value, removes) time. Reaching zero ends the timer. */
export function addTime(state: RestTimerState, seconds: number, now: number): RestTimerState {
  const delta = Math.round(seconds) * 1000;
  if (state.status === 'idle') return delta > 0 ? startTimer(seconds, now) : IDLE;
  const remaining = Math.min(MAX_REST_SECONDS * 1000, remainingMs(state, now) + delta);
  if (remaining <= 0) return IDLE;
  const durationMs = Math.max(remaining, state.durationMs + delta);
  if (state.status === 'paused') return { status: 'paused', remainingMs: remaining, durationMs };
  return { status: 'running', startedAt: state.startedAt, endsAt: now + remaining, durationMs };
}

export function pauseTimer(state: RestTimerState, now: number): RestTimerState {
  if (state.status !== 'running') return state;
  const remaining = remainingMs(state, now);
  if (remaining <= 0) return IDLE;
  return { status: 'paused', remainingMs: remaining, durationMs: state.durationMs };
}

export function resumeTimer(state: RestTimerState, now: number): RestTimerState {
  if (state.status !== 'paused') return state;
  return {
    status: 'running',
    startedAt: now - (state.durationMs - state.remainingMs),
    endsAt: now + state.remainingMs,
    durationMs: state.durationMs,
  };
}

export function skipTimer(): RestTimerState {
  return IDLE;
}

/** Restores persisted state; anything invalid or already expired becomes idle. */
export function restoreTimer(value: unknown, now: number): RestTimerState {
  const parsed = restTimerStateSchema.safeParse(value);
  if (!parsed.success) return IDLE;
  if (isExpired(parsed.data, now)) return IDLE;
  return parsed.data;
}

/** "1:30", "0:05", "12:00" — rounds UP so the display never shows 0:00 while time remains. */
export function formatCountdown(ms: number): string {
  const total = Math.max(0, Math.ceil(ms / 1000));
  const m = Math.floor(total / 60);
  const s = total % 60;
  return `${m}:${s.toString().padStart(2, '0')}`;
}
