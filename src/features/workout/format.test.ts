import { toKg } from '@/core/units/units';
import { formatDuration, formatSetLine, loadColumnLabel } from './format';

describe('set formatting', () => {
  it('formats each load type', () => {
    const s = (
      weightKg: number | null,
      reps: number | null,
      durationSeconds: number | null = null,
    ) => ({
      weightKg,
      reps,
      durationSeconds,
    });
    expect(formatSetLine(s(80, 8), 'weight_reps', 'kg')).toBe('80 kg × 8');
    expect(formatSetLine(s(toKg(225, 'lb'), 5), 'weight_reps', 'lb')).toBe('225 lb × 5');
    expect(formatSetLine(s(null, 10), 'bodyweight_reps', 'kg')).toBe('BW × 10');
    expect(formatSetLine(s(20, 6), 'weighted_bodyweight', 'kg')).toBe('BW +20 kg × 6');
    expect(formatSetLine(s(30, 8), 'assisted_bodyweight', 'kg')).toBe('BW −30 kg × 8');
    expect(formatSetLine(s(null, null, 90), 'duration', 'kg')).toBe('1:30');
  });

  it('formats durations and column labels', () => {
    expect(formatDuration(45)).toBe('45 s');
    expect(formatDuration(120)).toBe('2 min');
    expect(formatDuration(75)).toBe('1:15');
    expect(loadColumnLabel('weight_reps', 'lb')).toBe('lb');
    expect(loadColumnLabel('assisted_bodyweight', 'kg')).toBe('−kg');
    expect(loadColumnLabel('duration', 'kg')).toBeNull();
  });
});
