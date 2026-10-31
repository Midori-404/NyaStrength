import { formatMetric, fromDisplay, metricUnit, toDisplay } from './units';

it('converts and formats body measurements', () => {
  expect(metricUnit('mass', 'lb')).toBe('lb');
  expect(metricUnit('length', 'lb')).toBe('in');
  expect(metricUnit('length', 'kg')).toBe('cm');
  expect(formatMetric('mass', 80, 'kg')).toBe('80 kg');
  expect(formatMetric('mass', 80, 'lb')).toBe('176.4 lb');
  expect(formatMetric('length', 2.54 * 32, 'lb')).toBe('32 in');
  expect(formatMetric('percent', 15.25, 'kg')).toBe('15.3%');
  expect(fromDisplay('length', 32, 'lb')).toBeCloseTo(81.28, 6);
  expect(toDisplay('mass', fromDisplay('mass', 180, 'lb'), 'lb')).toBeCloseTo(180, 9);
});
