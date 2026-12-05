import { useMutation, useQuery, useQueryClient } from '@tanstack/react-query';
import { z } from 'zod';

import {
  ALARM_SETTINGS_KEY,
  parseAlarmSettings,
  type AlarmSettings,
} from '@/core/alarm/alarmSettings';
import { useRepositories } from '../RepositoryProvider';

const KEY = ['preferences', 'alarm'] as const;

export function useAlarmSettings() {
  const repos = useRepositories();
  return useQuery({
    queryKey: KEY,
    queryFn: async () => parseAlarmSettings(await repos.kv.get(ALARM_SETTINGS_KEY, z.unknown())),
    meta: { tables: ['app_kv'] },
  });
}

// Saves run one after another, each merging its change into the value stored at that moment,
// so quick successive changes (from any screen) never overwrite each other.
let saving: Promise<unknown> = Promise.resolve();

/** Saves a change to the alarm settings; resolves with the merged, stored settings. */
export function useSaveAlarmSettings() {
  const repos = useRepositories();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (patch: Partial<AlarmSettings>) => {
      const run = saving.then(async () => {
        const current = parseAlarmSettings(await repos.kv.get(ALARM_SETTINGS_KEY, z.unknown()));
        const next: AlarmSettings = { ...current, ...patch };
        await repos.kv.set(ALARM_SETTINGS_KEY, next);
        return next;
      });
      saving = run.catch(() => undefined);
      return run;
    },
    onMutate: async (patch) => {
      await client.cancelQueries({ queryKey: KEY });
      const previous = client.getQueryData<AlarmSettings>(KEY);
      if (previous) client.setQueryData(KEY, { ...previous, ...patch });
      return { previous };
    },
    onSuccess: (stored) => client.setQueryData(KEY, stored),
    onError: (_e, _s, context) => {
      if (context?.previous) client.setQueryData(KEY, context.previous);
    },
  });
}
