import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import { normalizeProgressLayout, type ProgressLayout } from '@/core/analytics/progressLayout';
import { useRepositories } from '../RepositoryProvider';
import { queryKeys } from './keys';

/** app_kv key for the Progress tab's section choice (device-local display preference). */
export const PROGRESS_LAYOUT_KEY = 'ui.progressLayout';

export function useProgressLayout() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.progressLayout,
    queryFn: async () =>
      normalizeProgressLayout(await repos.kv.get(PROGRESS_LAYOUT_KEY, z.unknown())),
    meta: { tables: ['app_kv'] },
  });
}

export function useSaveProgressLayout() {
  const repos = useRepositories();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (layout: ProgressLayout) => repos.kv.set(PROGRESS_LAYOUT_KEY, layout),
    // Apply instantly so toggles and reordering feel immediate; the change bus re-reads after.
    onMutate: async (layout) => {
      await client.cancelQueries({ queryKey: queryKeys.progressLayout });
      const previous = client.getQueryData<ProgressLayout>(queryKeys.progressLayout);
      client.setQueryData(queryKeys.progressLayout, layout);
      return { previous };
    },
    onError: (_error, _layout, context) => {
      if (context?.previous) client.setQueryData(queryKeys.progressLayout, context.previous);
    },
  });
}
