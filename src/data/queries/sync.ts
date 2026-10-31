import { useQuery } from '@tanstack/react-query';
import { eq } from 'drizzle-orm';

import { syncMetadata } from '@/db/schema';
import { useServices } from '@/features/boot/ServicesProvider';
import { SYNC_SCOPE } from '@/sync/engine';
import { SYNC_TABLES } from '@/sync/tables';

const SYNCED_TABLES = [...SYNC_TABLES.map((s) => s.local), 'sync_metadata'] as const;

/**
 * Rows waiting to be uploaded. Only counted while signed in (enabled), so devices that don't
 * sync never pay for the extra reads after every change.
 */
export function useSyncPending(enabled: boolean) {
  const { sync } = useServices();
  return useQuery({
    queryKey: ['sync', 'pending'],
    queryFn: () => sync.pendingCount(),
    meta: { tables: SYNCED_TABLES },
    enabled,
  });
}

/** Persisted sync metadata (last successful sync survives restarts). */
export function useSyncMeta() {
  const { gate } = useServices();
  return useQuery({
    queryKey: ['sync', 'meta'],
    queryFn: () =>
      gate.read(async (db) => {
        const row = await db
          .select()
          .from(syncMetadata)
          .where(eq(syncMetadata.scope, SYNC_SCOPE))
          .get();
        return { lastSyncAt: row?.lastSyncAt ?? null, lastError: row?.lastError ?? null };
      }),
    meta: { tables: ['sync_metadata'] },
  });
}
