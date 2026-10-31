import { estimate1rm } from './e1rm';

describe('estimate1rm', () => {
  it('Epley', () => {
    expect(estimate1rm(100, 5)).toBeCloseTo(116.667, 3);
    expect(estimate1rm(80, 8)).toBeCloseTo(101.333, 3);
    expect(estimate1rm(100, 10, 'epley')).toBeCloseTo(133.333, 3);
  });

  it('Brzycki', () => {
    expect(estimate1rm(100, 5, 'brzycki')).toBeCloseTo(112.5, 3);
    expect(estimate1rm(100, 10, 'brzycki')).toBeCloseTo(133.333, 3);
  });

  it('a single rep is the 1RM', () => {
    expect(estimate1rm(140, 1)).toBe(140);
    expect(estimate1rm(140, 1, 'brzycki')).toBe(140);
  });

  it('gives no estimate for unreliable or invalid sets', () => {
    expect(estimate1rm(60, 13)).toBeNull();
    expect(estimate1rm(60, 0)).toBeNull();
    expect(estimate1rm(0, 5)).toBeNull();
    expect(estimate1rm(null, 5)).toBeNull();
    expect(estimate1rm(60, null)).toBeNull();
    expect(estimate1rm(60, 2.5)).toBeNull();
  });
});
