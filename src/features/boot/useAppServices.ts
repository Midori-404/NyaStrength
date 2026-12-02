import { useCallback, useEffect, useState } from 'react';

import { openAppDatabase } from '@/db/client';
import type { MigrationBundle } from '@/db/migrate';
import migrations from '@/db/migrations/migrations';
import { systemClock } from '@/db/types';
import { readCloudConfig } from '@/services/cloud/config';
import { kvSessionStorage } from '@/services/cloud/kvSessionStorage';
import { accountLinks } from '@/services/cloud/links';
import { isOnline } from '@/services/network';
import { readAlarmSettings } from '@/core/alarm/alarmSettings';
import { createAlarmReminderScheduler } from '@/features/reminders/alarmReminderScheduler';
import { alarm } from '@/services/alarm';
import { createDeviceReminderScheduler } from '@/services/reminderNotifications';
import { notificationPermission } from '@/services/restNotifications';
import { createSupabaseCloud } from '@/services/cloud/supabaseCloud';
import { createAppServices, type AppServices } from './createAppServices';
import { createDeviceNotifier } from './deviceNotifier';

const cloudConfig = readCloudConfig();

export type BootState =
  | { status: 'loading' }
  | { status: 'ready'; services: AppServices }
  | { status: 'error'; error: unknown };

/**
 * Opens and prepares the on-device database once, after the first render, so the native
 * splash screen stays visible while migrations/seeding run. Errors surface with a retry.
 */
export function useAppServices(): BootState & { retry: () => void } {
  const [state, setState] = useState<BootState>({ status: 'loading' });
  const [attempt, setAttempt] = useState(0);

  useEffect(() => {
    let cancelled = false;
    let services: AppServices | null = null;
    openAppDatabase()
      .then((gate) =>
        createAppServices(gate, migrations as MigrationBundle, systemClock, createDeviceNotifier, {
          makeCloud: cloudConfig
            ? (repos) =>
                createSupabaseCloud(cloudConfig, kvSessionStorage(repos.kv), accountLinks())
            : undefined,
          isOnline,
          makeReminderScheduler: (repos) =>
            createAlarmReminderScheduler({
              notifications: createDeviceReminderScheduler(),
              alarm,
              readSettings: () => readAlarmSettings(repos.kv),
              askNotifications: () => notificationPermission(true, true),
            }),
        }),
      )
      .then((created) => {
        services = created;
        if (cancelled) {
          created.dispose();
          return;
        }
        setState({ status: 'ready', services: created });
      })
      .catch((error: unknown) => {
        console.error('Database initialisation failed', error);
        if (!cancelled) setState({ status: 'error', error });
      });
    return () => {
      cancelled = true;
      services?.dispose();
    };
  }, [attempt]);

  const retry = useCallback(() => {
    setState({ status: 'loading' });
    setAttempt((n) => n + 1);
  }, []);

  return { ...state, retry };
}
