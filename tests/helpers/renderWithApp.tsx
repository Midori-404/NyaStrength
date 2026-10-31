/**
 * Renders UI with the REAL app services (SQLite via better-sqlite3, repositories, query
 * client, rest timer with a recording notifier) so component tests exercise the full stack.
 */
import { QueryClientProvider } from '@tanstack/react-query';
import { render } from '@testing-library/react-native';
import type { ReactElement } from 'react';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { RepositoryProvider } from '@/data/RepositoryProvider';
import { createAppServices, type AppServices } from '@/features/boot/createAppServices';
import { ServicesProvider } from '@/features/boot/ServicesProvider';
import type { RestNotifier } from '@/features/workout/restTimerStore';
import type { ReminderScheduler } from '@/features/reminders/reminderService';
import type { Cloud } from '@/services/cloud/types';
import { OverlayHost, useDialogStore, useToastStore } from '@/ui';
import { bundle, createRawTestDb } from './testDb';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

export async function createTestServices(
  options: { cloud?: Cloud; reminderScheduler?: ReminderScheduler } = {},
) {
  const { gate, sqlite } = createRawTestDb();
  const notifications: number[] = [];
  const notifier: RestNotifier = {
    schedule: async (endsAt) => {
      notifications.push(endsAt);
      return `n${notifications.length}`;
    },
    cancel: async () => undefined,
    alertNow: () => undefined,
  };
  const services = await createAppServices(
    gate,
    bundle,
    () => Date.now(),
    () => notifier,
    // No garbage-collection timers (e.g. a finished mutation's) may outlive a test.
    {
      gcTime: Infinity,
      makeCloud: options.cloud ? () => options.cloud! : undefined,
      reminderScheduler: options.reminderScheduler,
    },
  );
  return { services, sqlite, notifications };
}

export async function renderWithApp(ui: ReactElement, services: AppServices) {
  const utils = await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <QueryClientProvider client={services.queryClient}>
        <RepositoryProvider repositories={services.repositories}>
          <ServicesProvider services={services}>
            {ui}
            <OverlayHost />
          </ServicesProvider>
        </RepositoryProvider>
      </QueryClientProvider>
    </SafeAreaProvider>,
  );
  return {
    ...utils,
    async cleanup() {
      await utils.unmount();
      services.dispose();
      services.queryClient.clear();
      useToastStore.getState().clear();
      useDialogStore.setState({ current: null });
    },
  };
}
