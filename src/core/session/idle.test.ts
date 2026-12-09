import { idleFinishAt, idleLabel, isIdleTooLong } from './idle';

const MIN = 60_000;

describe('idle workouts', () => {
  const active = { status: 'active', lastActivityAt: 1_000_000 };

  it('is due the chosen time after the last activity', () => {
    expect(idleFinishAt(active, 30)).toBe(1_000_000 + 30 * MIN);
    expect(isIdleTooLong(active, 30, 1_000_000 + 30 * MIN - 1)).toBe(false);
    expect(isIdleTooLong(active, 30, 1_000_000 + 30 * MIN)).toBe(true);
  });

  it('never when off, or while paused', () => {
    expect(idleFinishAt(active, null)).toBeNull();
    expect(isIdleTooLong({ ...active, status: 'paused' }, 30, Number.MAX_SAFE_INTEGER)).toBe(false);
  });

  it('labels the choices', () => {
    expect([null, 15, 60, 90, 120].map(idleLabel)).toEqual([
      'Off',
      '15 min',
      '1 h',
      '1 h 30 min',
      '2 h',
    ]);
  });
});
