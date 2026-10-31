import type { DateRange } from '@/core/analytics/analytics';
import type { ExerciseFilter } from '../repositories/exerciseRepository';
import type { HistoryFilter } from '../repositories/historyRepository';

/** Central query-key factory. Keys are arrays so related queries can be invalidated by prefix. */
export const queryKeys = {
  profile: ['profile'] as const,
  databaseInfo: ['diagnostics', 'database'] as const,
  exercises: (filter: ExerciseFilter) => ['exercises', 'list', filter] as const,
  exercise: (id: string) => ['exercises', 'detail', id] as const,
  exerciseHistory: (id: string) => ['exercises', 'history', id] as const,
  programs: ['routines', 'programs'] as const,
  templates: ['routines', 'templates'] as const,
  template: (id: string) => ['routines', 'template', id] as const,
  activeSession: ['sessions', 'active'] as const,
  session: (id: string) => ['sessions', 'detail', id] as const,
  sessionSummary: (id: string) => ['sessions', 'summary', id] as const,
  recentSessions: (limit: number) => ['sessions', 'recent', limit] as const,
  history: (filter: HistoryFilter) => ['history', 'list', filter] as const,
  historyBetween: (from: number, to: number) => ['history', 'between', from, to] as const,
  sessionPoints: (range: DateRange) => ['analytics', 'sessions', range] as const,
  exerciseSeries: (id: string, range: DateRange) => ['analytics', 'exercise', id, range] as const,
  exerciseStats: (id: string) => ['analytics', 'stats', id] as const,
  recentRecords: (limit: number) => ['records', 'recent', limit] as const,
  exerciseRecords: (id: string) => ['records', 'exercise', id] as const,
  badges: ['records', 'badges'] as const,
  metricTypes: ['body', 'types'] as const,
  metricEntries: (typeId: string) => ['body', 'entries', typeId] as const,
  progressLayout: ['preferences', 'progressLayout'] as const,
  muscleSets: (range: DateRange) => ['analytics', 'muscles', range] as const,
};
