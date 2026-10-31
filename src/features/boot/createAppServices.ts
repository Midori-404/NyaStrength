import type { QueryClient } from '@tanstack/react-query';
import type { StoreApi } from 'zustand/vanilla';

import { ChangeBus } from '@/data/events';
import { createAppQueryClient } from '@/data/queries/queryClient';
import { createRepositories, type Repositories } from '@/data/repositories';
import { initializeDatabase } from '@/db/bootstrap';
import type { DatabaseGate } from '@/db/gate';
import type { MigrationBundle } from '@/db/migrate';
import type { Clock } from '@/db/types';
import {
  createRestTimerStore,
  type RestNotifier,
  type RestTimerStoreState,
} from '@/features/workout/restTimerStore';

export type AppServices = {
  gate: DatabaseGate;
  bus: ChangeBus;
  repositories: Repositories;
  queryClient: QueryClient;
  restTimer: StoreApi<RestTimerStoreState>;
  dispose: () => void;
};

/** Notifier used when none is supplied (tests, platforms without notifications). */
export const silentNotifier: RestNotifier = {
  schedule: async () => null,
  cancel: async () => undefined,
  alertNow: () => undefined,
};

/**
 * Wires the app: migrate + seed the database, then build repositories, the query client and
 * the rest timer. Pure function of its inputs so it can be tested against an in-memory database.
 */
export async function createAppServices(
  gate: DatabaseGate,
  migrations: MigrationBundle,
  now: Clock,
  makeNotifier: (repositories: Repositories) => RestNotifier = () => silentNotifier,
  options: { gcTime?: number } = {},
): Promise<AppServices> {
  await initializeDatabase(gate, migrations, now());
  const bus = new ChangeBus();
  const repositories = createRepositories({ gate, now, bus });
  const { client, dispose } = createAppQueryClient(bus, { gcTime: options.gcTime });
  const restTimer = createRestTimerStore({
    kv: repositories.kv,
    notifier: makeNotifier(repositories),
    now,
  });
  await restTimer.getState().hydrate();
  return { gate, bus, repositories, queryClient: client, restTimer, dispose };
}
