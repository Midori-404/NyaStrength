import { parseDateTime, parseMinutes } from './parseDateTime';

it('parses local date-times and minutes', () => {
  expect(parseDateTime('2026-10-31 18:30')).toBe(new Date(2026, 9, 31, 18, 30).getTime());
  expect(parseDateTime('31/10/2026')).toBeNull();
  expect(parseDateTime('2026-13-01 10:00')).toBeNull();
  expect(parseMinutes('75')).toBe(75);
  expect(parseMinutes('0')).toBeNull();
  expect(parseMinutes('1.5')).toBeNull();
  expect(parseMinutes('2000')).toBeNull();
});
