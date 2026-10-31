import { createAnalyticsRepository } from './analyticsRepository';
import { createBodyRepository } from './bodyRepository';
import type { RepositoryContext } from './context';
import { createDataRepository } from './dataRepository';
import { createDiagnosticsRepository } from './diagnosticsRepository';
import { createExerciseRepository } from './exerciseRepository';
import { createHistoryRepository } from './historyRepository';
import { createKvRepository } from './kvRepository';
import { createProfileRepository } from './profileRepository';
import { createRecordsRepository } from './recordsRepository';
import { createRemindersRepository } from './remindersRepository';
import { createRoutineRepository } from './routineRepository';
import { createSessionRepository } from './sessionRepository';

export type { RepositoryContext } from './context';
export { ActiveSessionError } from './shared';

/** All repositories, built from one context. Feature phases add their repositories here. */
export function createRepositories(ctx: RepositoryContext) {
  return {
    profile: createProfileRepository(ctx),
    kv: createKvRepository(ctx),
    diagnostics: createDiagnosticsRepository(ctx),
    exercises: createExerciseRepository(ctx),
    routines: createRoutineRepository(ctx),
    sessions: createSessionRepository(ctx),
    history: createHistoryRepository(ctx),
    analytics: createAnalyticsRepository(ctx),
    records: createRecordsRepository(ctx),
    body: createBodyRepository(ctx),
    data: createDataRepository(ctx),
    reminders: createRemindersRepository(ctx),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
