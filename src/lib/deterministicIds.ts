/**
 * Deterministic UUIDv5 ids. Pure module (no Expo imports) so Node scripts can use it.
 * Used where two devices must independently produce the SAME id (built-in exercises,
 * favourites, PRs, badges), which makes sync idempotent and prevents duplicates.
 */
import { v5 as uuidv5, validate } from 'uuid';

/** Fixed namespace for NyaStrength deterministic ids. Never change this value. */
export const NYA_NAMESPACE = 'f197181c-9bd0-459f-b1d5-1465e14e827b';

export function deterministicId(name: string): string {
  return uuidv5(name, NYA_NAMESPACE);
}

export function isUuid(value: unknown): value is string {
  return typeof value === 'string' && validate(value);
}

/** Stable ids for built-in / derived records. Keep the prefixes stable forever. */
export const builtinIds = {
  exercise: (slug: string) => deterministicId(`exercise:${slug}`),
  metricType: (key: string) => deterministicId(`metric-type:${key}`),
  favorite: (exerciseId: string) => deterministicId(`favorite:${exerciseId}`),
  record: (sourceId: string, recordType: string) => deterministicId(`pr:${sourceId}:${recordType}`),
  achievement: (badgeKey: string) => deterministicId(`badge:${badgeKey}`),
};
