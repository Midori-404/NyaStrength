import type { RepositoryContext } from './context';
import { createDiagnosticsRepository } from './diagnosticsRepository';
import { createExerciseRepository } from './exerciseRepository';
import { createKvRepository } from './kvRepository';
import { createProfileRepository } from './profileRepository';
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
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
