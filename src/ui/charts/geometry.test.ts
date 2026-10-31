import {
  areaPath,
  clampTooltip,
  columnLayout,
  columnPath,
  linePath,
  nearestIndex,
  plotBox,
  scale,
  yAxis,
} from './geometry';

describe('chart geometry', () => {
  const box = plotBox(344, 180);

  it('plots inside the padding', () => {
    expect(box).toEqual({ left: 44, right: 330, top: 14, bottom: 156, width: 286, height: 142 });
  });

  it('scales linearly and handles a zero span', () => {
    expect(scale(0, 10, 0, 100)(5)).toBe(50);
    expect(scale(5, 5, 0, 100)(5)).toBe(0);
  });

  it('y axis is zero-based for magnitudes, tight for progression', () => {
    expect(yAxis([1200, 3400], box, true).ticks[0]).toBe(0);
    const tight = yAxis([100, 112.5], box, false);
    expect(tight.ticks[0]).toBeGreaterThan(0);
    expect(tight.y(tight.ticks[0]!)).toBe(box.bottom);
    expect(tight.y(tight.ticks[tight.ticks.length - 1]!)).toBe(box.top);
  });

  it('builds paths', () => {
    expect(
      linePath([
        { x: 0, y: 10 },
        { x: 5, y: 2 },
      ]),
    ).toBe('M0.00,10.00 L5.00,2.00');
    expect(
      areaPath(
        [
          { x: 0, y: 10 },
          { x: 5, y: 2 },
        ],
        20,
      ),
    ).toBe('M0.00,10.00 L5.00,2.00 L5.00,20.00 L0.00,20.00 Z');
    expect(areaPath([], 20)).toBe('');
  });

  it('columns: rounded top, square base, never taller than their value, ≤24px', () => {
    const d = columnPath(10, 20, 50, 100);
    expect(d.startsWith('M10,100 L10,54')).toBe(true);
    expect(columnPath(10, 20, 100, 100)).toBe(''); // zero value draws nothing
    const many = columnLayout(52, box);
    expect(many.barWidth).toBeLessThanOrEqual(24);
    expect(many.slot - many.barWidth).toBeGreaterThanOrEqual(2);
    expect(columnLayout(2, box).barWidth).toBe(24);
  });

  it('finds the nearest point', () => {
    const xs = [0, 10, 20, 30];
    expect(nearestIndex(xs, -5)).toBe(0);
    expect(nearestIndex(xs, 14)).toBe(1);
    expect(nearestIndex(xs, 16)).toBe(2);
    expect(nearestIndex(xs, 99)).toBe(3);
    expect(nearestIndex([], 5)).toBe(-1);
  });

  it('keeps tooltips on screen', () => {
    expect(clampTooltip(5, 100, 300)).toBe(0);
    expect(clampTooltip(295, 100, 300)).toBe(200);
    expect(clampTooltip(150, 100, 300)).toBe(100);
  });
});
