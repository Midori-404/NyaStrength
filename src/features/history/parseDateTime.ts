import { isValid, parse } from 'date-fns';

/** Parses "2026-10-31 18:30" (local time). Returns null when invalid. */
export function parseDateTime(text: string): number | null {
  const d = parse(text.trim(), 'yyyy-MM-dd HH:mm', new Date());
  return isValid(d) ? d.getTime() : null;
}

/** Parses a duration in whole minutes, 1–1440. */
export function parseMinutes(text: string): number | null {
  const t = text.trim();
  if (!/^\d+$/.test(t)) return null;
  const n = Number(t);
  return n >= 1 && n <= 1440 ? n : null;
}
