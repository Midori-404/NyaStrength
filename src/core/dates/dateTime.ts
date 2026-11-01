/** Local date + time helpers for the date-and-time picker. Pure. */
import { set, startOfDay } from 'date-fns';

/** The instant at hour:minute (local time) on the given day. DST-safe. */
export function combineDateTime(day: number, hour: number, minute: number): number {
  return set(startOfDay(day), {
    hours: hour,
    minutes: minute,
    seconds: 0,
    milliseconds: 0,
  }).getTime();
}

export type DateTimeParts = { day: number; hour: number; minute: number };

export function splitDateTime(t: number): DateTimeParts {
  const d = new Date(t);
  return { day: startOfDay(d).getTime(), hour: d.getHours(), minute: d.getMinutes() };
}
