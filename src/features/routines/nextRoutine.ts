import type { TemplateSummary } from '@/data/repositories/routineRepository';

/**
 * The routine to do next in a rotating split: the one done longest ago, never-done ones
 * first (in their saved order). Null when there are no routines.
 */
export function nextRoutine<T extends Pick<TemplateSummary, 'lastPerformedAt'>>(
  routines: readonly T[],
): T | null {
  let best: T | null = null;
  for (const r of routines) {
    if (best === null || (r.lastPerformedAt ?? 0) < (best.lastPerformedAt ?? 0)) best = r;
  }
  return best;
}
