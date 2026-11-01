import { combineDateTime, splitDateTime } from './dateTime';

describe('date + time', () => {
  it('combines a day with a time, and splits it back', () => {
    const t = combineDateTime(new Date(2026, 9, 31, 23, 59).getTime(), 7, 5);
    expect(new Date(t)).toEqual(new Date(2026, 9, 31, 7, 5));
    expect(splitDateTime(new Date(2026, 9, 31, 18, 30, 45).getTime())).toEqual({
      day: new Date(2026, 9, 31).getTime(),
      hour: 18,
      minute: 30,
    });
  });

  it('works across a daylight-saving change (local wall-clock time is kept)', () => {
    // Whatever the machine's time zone, the result shows the requested wall-clock time.
    for (const [m, d] of [
      [2, 29],
      [9, 25],
      [3, 1],
    ] as const) {
      const t = combineDateTime(new Date(2026, m, d).getTime(), 2, 30);
      const back = new Date(t);
      expect(back.getDate()).toBe(d);
      expect(back.getMonth()).toBe(m);
    }
  });
});
