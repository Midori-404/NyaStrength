import {
  IDLE,
  addTime,
  formatCountdown,
  isExpired,
  pauseTimer,
  progress,
  remainingMs,
  restoreTimer,
  resumeTimer,
  skipTimer,
  startTimer,
} from './restTimer';

const T0 = 1_000_000;

describe('rest timer', () => {
  it('counts down from an absolute end time', () => {
    const s = startTimer(90, T0);
    expect(s).toEqual({
      status: 'running',
      startedAt: T0,
      endsAt: T0 + 90_000,
      durationMs: 90_000,
    });
    expect(remainingMs(s, T0 + 30_000)).toBe(60_000);
    expect(progress(s, T0 + 45_000)).toBeCloseTo(0.5);
    expect(isExpired(s, T0 + 89_999)).toBe(false);
    expect(isExpired(s, T0 + 90_000)).toBe(true);
    expect(remainingMs(s, T0 + 999_999)).toBe(0);
  });

  it('survives the app being suspended: time keeps passing while not ticking', () => {
    const s = startTimer(120, T0);
    // App backgrounded for 100 s with no ticks at all:
    expect(remainingMs(s, T0 + 100_000)).toBe(20_000);
  });

  it('adds and removes time', () => {
    let s = startTimer(60, T0);
    s = addTime(s, 15, T0 + 10_000);
    expect(remainingMs(s, T0 + 10_000)).toBe(65_000);
    s = addTime(s, 30, T0 + 10_000);
    expect(remainingMs(s, T0 + 10_000)).toBe(95_000);
    expect(addTime(s, -200, T0 + 10_000)).toEqual(IDLE);
  });

  it('adding time to an idle timer starts it', () => {
    expect(addTime(IDLE, 30, T0)).toEqual(startTimer(30, T0));
    expect(addTime(IDLE, -30, T0)).toEqual(IDLE);
  });

  it('pauses and resumes without losing time', () => {
    let s = startTimer(60, T0);
    s = pauseTimer(s, T0 + 20_000);
    expect(s).toEqual({ status: 'paused', remainingMs: 40_000, durationMs: 60_000 });
    // Time passes while paused: nothing changes.
    expect(remainingMs(s, T0 + 500_000)).toBe(40_000);
    s = resumeTimer(s, T0 + 500_000);
    expect(remainingMs(s, T0 + 510_000)).toBe(30_000);
    expect(progress(s, T0 + 510_000)).toBeCloseTo(0.5);
  });

  it('adding time while paused keeps it paused', () => {
    const s = addTime(pauseTimer(startTimer(60, T0), T0 + 30_000), 15, T0 + 40_000);
    expect(s).toEqual({ status: 'paused', remainingMs: 45_000, durationMs: 75_000 });
  });

  it('skips', () => {
    expect(skipTimer()).toEqual(IDLE);
  });

  it('ignores invalid transitions', () => {
    expect(pauseTimer(IDLE, T0)).toEqual(IDLE);
    const running = startTimer(60, T0);
    expect(resumeTimer(running, T0)).toBe(running);
    expect(pauseTimer(running, T0 + 61_000)).toEqual(IDLE);
  });

  it('clamps durations', () => {
    expect(startTimer(0, T0)).toEqual(IDLE);
    expect(startTimer(-5, T0)).toEqual(IDLE);
    expect(remainingMs(startTimer(99_999, T0), T0)).toBe(3_600_000);
  });

  it('restores persisted state after a restart, discarding expired or corrupt state', () => {
    const s = startTimer(90, T0);
    const persisted = JSON.parse(JSON.stringify(s));
    expect(restoreTimer(persisted, T0 + 60_000)).toEqual(s);
    expect(restoreTimer(persisted, T0 + 91_000)).toEqual(IDLE);
    expect(restoreTimer({ status: 'running', endsAt: 'soon' }, T0)).toEqual(IDLE);
    expect(restoreTimer(null, T0)).toEqual(IDLE);
    const paused = pauseTimer(s, T0 + 10_000);
    expect(restoreTimer(paused, T0 + 9_999_999)).toEqual(paused);
  });

  it('formats the countdown, rounding up', () => {
    expect(formatCountdown(90_000)).toBe('1:30');
    expect(formatCountdown(4_001)).toBe('0:05');
    expect(formatCountdown(1)).toBe('0:01');
    expect(formatCountdown(0)).toBe('0:00');
    expect(formatCountdown(720_000)).toBe('12:00');
  });
});
