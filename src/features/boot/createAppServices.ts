import type { QueryClient } from '@tanstack/react-query';

import { ChangeBus } from '@/data/events';
import { createAppQueryClient } from '@/data/queries/queryClient';
import { createRepositories, type Repositories } from '@/data/repositories';
import { initializeDatabase } from '@/db/bootstrap';
import type { DatabaseGate } from '@/db/gate';
import type { MigrationBundle } from '@/db/migrate';
import type { Clock } from '@/db/types';

export type AppServices = {
  gate: DatabaseGate;
  bus: ChangeBus;
  repositories: Repositories;
  queryClient: QueryClient;
  dispose: () => void;
};

/**
 * Wires the app: migrate + seed the database, then build repositories and the query client.
 * Pure function of its inputs so it can be tested against an in-memory database.
 */
export async function createAppServices(
  gate: DatabaseGate,
  migrations: MigrationBundle,
  now: Clock,
): Promise<AppServices> {
  await initializeDatabase(gate, migrations, now());
  const bus = new ChangeBus();
  const repositories = createRepositories({ gate, now, bus });
  const { client, dispose } = createAppQueryClient(bus);
  return { gate, bus, repositories, queryClient: client, dispose };
}
