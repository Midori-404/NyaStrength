import type { DatabaseGate } from '@/db/gate';
import type { Clock } from '@/db/types';
import type { ChangeBus } from '../events';

/**
 * Dependencies every repository receives. Injected so tests control db, time and events.
 * Repositories emit change events only AFTER a write has committed.
 */
export type RepositoryContext = {
  gate: DatabaseGate;
  now: Clock;
  bus: ChangeBus;
};

/** Timestamps + dirty flag for a newly created synced row. */
export function insertStamp(now: number) {
  return { createdAt: now, updatedAt: now, deletedAt: null, dirty: true } as const;
}

/** Timestamps + dirty flag for an updated synced row. */
export function updateStamp(now: number) {
  return { updatedAt: now, dirty: true } as const;
}

/** Soft-delete marker so the deletion propagates through sync. */
export function deleteStamp(now: number) {
  return { deletedAt: now, updatedAt: now, dirty: true } as const;
}
