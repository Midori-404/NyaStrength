import { useInfiniteQuery, useQuery } from '@tanstack/react-query';

import type { DateRange } from '@/core/analytics/analytics';
import { useRepositories } from '../RepositoryProvider';
import type { HistoryFilter } from '../repositories/historyRepository';
import { queryKeys } from './keys';

const HISTORY_TABLES = [
  'workout_sessions',
  'workout_session_exercises',
  'workout_sets',
  'personal_records',
  'exercises',
] as const;
const RECORD_TABLES = ['personal_records', 'user_achievements', 'exercises'] as const;
const PAGE = 30;

export function useHistory(filter: HistoryFilter) {
  const repos = useRepositories();
  return useInfiniteQuery({
    queryKey: queryKeys.history(filter),
    queryFn: ({ pageParam }) => repos.history.list(filter, { limit: PAGE, offset: pageParam }),
    initialPageParam: 0,
    getNextPageParam: (last, all) => (last.length < PAGE ? undefined : all.length * PAGE),
    meta: { tables: HISTORY_TABLES },
    placeholderData: (previous) => previous,
  });
}

export function useHistoryBetween(from: number, to: number) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.historyBetween(from, to),
    queryFn: () => repos.history.between(from, to),
    meta: { tables: HISTORY_TABLES },
    placeholderData: (previous) => previous,
  });
}

export function useSessionPoints(range: DateRange) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.sessionPoints(range),
    queryFn: () => repos.analytics.sessions(range),
    meta: { tables: HISTORY_TABLES },
    placeholderData: (previous) => previous,
  });
}

export function useMuscleSets(range: DateRange) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.muscleSets(range),
    queryFn: () => repos.analytics.muscleSets(range),
    meta: { tables: HISTORY_TABLES },
    placeholderData: (previous) => previous,
  });
}

export function useExerciseSeries(exerciseId: string | undefined, range: DateRange) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.exerciseSeries(exerciseId ?? '', range),
    queryFn: () => repos.analytics.exerciseSeries(exerciseId!, range),
    enabled: Boolean(exerciseId),
    meta: { tables: [...HISTORY_TABLES, 'profile'] },
    placeholderData: (previous) => previous,
  });
}

export function useExerciseStats(exerciseId: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.exerciseStats(exerciseId ?? ''),
    queryFn: () => repos.analytics.exerciseStats(exerciseId!),
    enabled: Boolean(exerciseId),
    meta: { tables: [...HISTORY_TABLES, 'profile'] },
  });
}

export function useRecentRecords(limit = 10) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.recentRecords(limit),
    queryFn: () => repos.records.recent(limit),
    meta: { tables: RECORD_TABLES },
  });
}

export function useExerciseRecords(exerciseId: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.exerciseRecords(exerciseId ?? ''),
    queryFn: () => repos.records.forExercise(exerciseId!),
    enabled: Boolean(exerciseId),
    meta: { tables: RECORD_TABLES },
  });
}

export function useBadges() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.badges,
    queryFn: () => repos.records.badges(),
    meta: { tables: RECORD_TABLES },
  });
}

export function useMetricTypes() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.metricTypes,
    queryFn: () => repos.body.listTypes(),
    meta: { tables: ['body_metric_types', 'body_metrics'] },
  });
}

export function useMetricEntries(typeId: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.metricEntries(typeId ?? ''),
    queryFn: () => repos.body.entries(typeId!),
    enabled: Boolean(typeId),
    meta: { tables: ['body_metrics'] },
  });
}
