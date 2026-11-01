import { parseMinutes } from './parseDateTime';

it('parses durations in whole minutes', () => {
  expect(parseMinutes('75')).toBe(75);
  expect(parseMinutes(' 1440 ')).toBe(1440);
  expect(parseMinutes('0')).toBeNull();
  expect(parseMinutes('1.5')).toBeNull();
  expect(parseMinutes('2000')).toBeNull();
});
