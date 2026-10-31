import {
  ALL_DAYS,
  daysOf,
  describeDays,
  expoWeekdays,
  formatClock,
  nextOccurrence,
  orderedDays,
  reminderInputSchema,
  toggleDay,
} from './reminders';

const at = (y: number, m: number, d: number, h = 0, min = 0) =>
  new Date(y, m - 1, d, h, min).getTime();
// Mon, Wed, Fri
const MWF = (1 << 1) | (1 << 3) | (1 << 5);

describe('reminder days', () => {
  it('toggles and lists days', () => {
    expect(daysOf(MWF)).toEqual([1, 3, 5]);
    expect(daysOf(toggleDay(MWF, 3))).toEqual([1, 5]);
    expect(daysOf(toggleDay(MWF, 0))).toEqual([0, 1, 3, 5]);
  });

  it('maps to Expo weekly trigger numbers (1 = Sunday)', () => {
    expect(expoWeekdays(MWF)).toEqual([2, 4, 6]);
    expect(expoWeekdays(1)).toEqual([1]);
    expect(expoWeekdays(1 << 6)).toEqual([7]);
  });

  it('describes the schedule', () => {
    expect(describeDays(ALL_DAYS)).toBe('Every day');
    expect(describeDays(0b0111110)).toBe('Weekdays');
    expect(describeDays(0b1000001)).toBe('Weekends');
    expect(describeDays(MWF)).toBe('Mon, Wed, Fri');
    expect(describeDays(MWF | 1, 1)).toBe('Mon, Wed, Fri, Sun');
    expect(describeDays(MWF | 1, 0)).toBe('Sun, Mon, Wed, Fri');
    expect(orderedDays(6)).toEqual([6, 0, 1, 2, 3, 4, 5]);
    expect(formatClock(7, 5)).toBe('07:05');
  });

  it('finds the next occurrence', () => {
    const r = { weekdays: MWF, hour: 18, minute: 30 };
    // Saturday 31 Oct 2026, noon → Monday 2 Nov 18:30.
    expect(nextOccurrence(r, at(2026, 10, 31, 12))).toBe(at(2026, 11, 2, 18, 30));
    // Monday before 18:30 → today; at 18:30 exactly → Wednesday.
    expect(nextOccurrence(r, at(2026, 11, 2, 9))).toBe(at(2026, 11, 2, 18, 30));
    expect(nextOccurrence(r, at(2026, 11, 2, 18, 30))).toBe(at(2026, 11, 4, 18, 30));
    // Only one day a week, already passed today → a week later.
    expect(nextOccurrence({ weekdays: 1 << 1, hour: 6, minute: 0 }, at(2026, 11, 2, 7))).toBe(
      at(2026, 11, 9, 6, 0),
    );
    expect(nextOccurrence({ weekdays: 0, hour: 6, minute: 0 }, at(2026, 11, 2))).toBeNull();
  });

  it('validates input', () => {
    const ok = { weekdays: MWF, hour: 7, minute: 30, templateId: null, enabled: true };
    expect(reminderInputSchema.safeParse(ok).success).toBe(true);
    expect(reminderInputSchema.safeParse({ ...ok, weekdays: 0 }).error?.issues[0]?.message).toBe(
      'Choose at least one day',
    );
    expect(reminderInputSchema.safeParse({ ...ok, hour: 24 }).success).toBe(false);
    expect(reminderInputSchema.safeParse({ ...ok, minute: -1 }).success).toBe(false);
  });
});
