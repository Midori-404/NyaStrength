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

export function useSaveAlarmSettings() {
  const repos = useRepositories();
  const client = useQueryClient();
  return useMutation({
    mutationFn: (settings: AlarmSettings) => repos.kv.set(ALARM_SETTINGS_KEY, settings),
    onMutate: async (settings) => {
      await client.cancelQueries({ queryKey: KEY });
      const previous = client.getQueryData<AlarmSettings>(KEY);
      client.setQueryData(KEY, settings);
      return { previous };
    },
    onError: (_e, _s, context) => {
      if (context?.previous) client.setQueryData(KEY, context.previous);
    },
  });
}
