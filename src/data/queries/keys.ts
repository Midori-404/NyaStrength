import type { ExerciseFilter } from '../repositories/exerciseRepository';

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
};
