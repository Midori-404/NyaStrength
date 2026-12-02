import type { QueryClient } from '@tanstack/react-query';
import type { StoreApi } from 'zustand/vanilla';

import { ChangeBus } from '@/data/events';
import { createAppQueryClient } from '@/data/queries/queryClient';
import { createRepositories, type Repositories } from '@/data/repositories';
import { initializeDatabase } from '@/db/bootstrap';
import type { DatabaseGate } from '@/db/gate';
import type { MigrationBundle } from '@/db/migrate';
import type { Clock } from '@/db/types';
import { createCloudController, type CloudController } from '@/features/account/cloudController';
import {
  createReminderService,
  unavailableScheduler,
  type ReminderScheduler,
  type ReminderService,
} from '@/features/reminders/reminderService';
import { errorMessage } from '@/lib/errors';
import type { Cloud } from '@/services/cloud/types';
import { toast } from '@/ui';
import { createSyncEngine, type SyncEngine } from '@/sync/engine';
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
  sync: SyncEngine;
  account: CloudController;
  reminders: ReminderService;
  dispose: () => void;
};

export type AppServicesOptions = {
  gcTime?: number;
  /** Cloud backend (Supabase in the app); null/absent = offline-only build. */
  makeCloud?: (repositories: Repositories) => Cloud | null;
  isOnline?: () => Promise<boolean>;
  /** Local notifications for workout reminders (none in tests / on the web). */
  reminderScheduler?: ReminderScheduler;
  /** Like reminderScheduler, for one that needs the repositories (reads alarm settings). */
  makeReminderScheduler?: (repositories: Repositories) => ReminderScheduler;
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
  options: AppServicesOptions = {},
): Promise<AppServices> {
  await initializeDatabase(gate, migrations, now());
  const bus = new ChangeBus();
  const repositories = createRepositories({ gate, now, bus });
  const { client, dispose } = createAppQueryClient(bus, {
    gcTime: options.gcTime,
    onQueryError: (error) => {
      console.error('Loading data failed', error);
      toast.error(new Error(`Couldn't load data: ${errorMessage(error)}`));
    },
  });
  const restTimer = createRestTimerStore({
    kv: repositories.kv,
    notifier: makeNotifier(repositories),
    now,
  });
  await restTimer.getState().hydrate();
  const sync = createSyncEngine({ gate, bus, now });
  const account = createCloudController({
    cloud: options.makeCloud?.(repositories) ?? null,
    engine: sync,
    data: repositories.data,
    bus,
    now,
    isOnline: options.isOnline ?? (async () => true),
    onWiped: () => restTimer.getState().skip(),
  });
  const reminders = createReminderService(
    repositories,
    options.makeReminderScheduler?.(repositories) ??
      options.reminderScheduler ??
      unavailableScheduler,
  );
  return {
    gate,
    bus,
    repositories,
    queryClient: client,
    restTimer,
    sync,
    account,
    reminders,
    dispose: () => {
      account.dispose();
      dispose();
    },
  };
}
