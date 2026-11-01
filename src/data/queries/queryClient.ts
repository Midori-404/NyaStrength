import { QueryCache, QueryClient } from '@tanstack/react-query';

import { overlaps, type ChangeBus, type TableName } from '../events';

declare module '@tanstack/react-query' {
  interface Register {
    queryMeta: { tables?: readonly TableName[] };
    mutationMeta: { tables?: readonly TableName[] };
  }
}

/**
 * Query client for LOCAL data. Reads come from SQLite, so:
 *  - networkMode 'always': never pause a query because the device is offline.
 *  - staleTime Infinity: data only changes through repositories, which emit change
 *    events; we invalidate precisely instead of refetching on focus/mount.
 *  - retry false: a failing local query is a bug to surface, not a flaky network.
 * Returns an unsubscribe function alongside the client. Tests pass gcTime: Infinity so no
 * garbage-collection timers outlive the test.
 */
export function createAppQueryClient(
  bus: ChangeBus,
  options: {
    gcTime?: number;
    /** Called once per failed load, so a failure is never silent (the app shows a toast). */
    onQueryError?: (error: unknown) => void;
  } = {},
): { client: QueryClient; dispose: () => void } {
  const client = new QueryClient({
    queryCache: new QueryCache({
      onError: (error) => options.onQueryError?.(error),
    }),
    defaultOptions: {
      queries: {
        networkMode: 'always',
        staleTime: Infinity,
        gcTime: options.gcTime ?? 5 * 60 * 1000,
        retry: false,
        refetchOnWindowFocus: false,
        refetchOnReconnect: false,
      },
      mutations: { networkMode: 'always', retry: false, gcTime: options.gcTime ?? 5 * 60 * 1000 },
    },
  });

  const dispose = bus.subscribe((changed) => {
    void client.invalidateQueries({
      predicate: (query) => overlaps(query.meta?.tables, changed),
    });
  });

  return { client, dispose };
}
