import type { RepositoryContext } from './context';
import { createDiagnosticsRepository } from './diagnosticsRepository';
import { createKvRepository } from './kvRepository';
import { createProfileRepository } from './profileRepository';

export type { RepositoryContext } from './context';

/** All repositories, built from one context. Feature phases add their repositories here. */
export function createRepositories(ctx: RepositoryContext) {
  return {
    profile: createProfileRepository(ctx),
    kv: createKvRepository(ctx),
    diagnostics: createDiagnosticsRepository(ctx),
  };
}

export type Repositories = ReturnType<typeof createRepositories>;
