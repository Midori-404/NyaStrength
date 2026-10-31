/**
 * Account and sync orchestration.
 *
 * Data ownership (the rules the UI explains to the user):
 *  - Data on a device that never synced belongs to nobody; the first account to sign in
 *    adopts it (uploads it).
 *  - Once synced, the device's data belongs to that account. Signing out can keep it on the
 *    device (still linked to that account) or erase it.
 *  - Signing in with a DIFFERENT account while linked data is present is a conflict: the
 *    user chooses to erase this device and download the new account, or to move this
 *    device's data into the new account. Nothing is uploaded until they choose.
 *
 * Sync scheduling: runs on request (start, foreground, network back, local changes after a
 * short pause, every 5 minutes while active, manual). Concurrent requests coalesce into one
 * follow-up run. Failures retry with exponential backoff (5 s doubling, max 5 min).
 */
import { createStore, type StoreApi } from 'zustand/vanilla';

import type { ChangeBus, TableName } from '@/data/events';
import type { DataRepository } from '@/data/repositories/dataRepository';
import { CloudError, type Cloud, type CloudUser } from '@/services/cloud/types';
import { OwnerMismatchError, type SyncEngine } from '@/sync/engine';
import { SYNC_TABLES } from '@/sync/tables';

export type SyncStatus = 'off' | 'idle' | 'syncing' | 'offline' | 'error';

export type AccountState = {
  /** Cloud sync is available in this build. */
  configured: boolean;
  /** The stored session has been checked. */
  ready: boolean;
  user: CloudUser | null;
  /** Signed in, but this device holds another account's data (waiting for a choice). */
  conflict: boolean;
  status: SyncStatus;
  error: string | null;
  lastSyncAt: number | null;
};

export type SyncReason =
  'start' | 'sign-in' | 'foreground' | 'network' | 'local-change' | 'interval' | 'manual' | 'retry';

export type CloudControllerDeps = {
  cloud: Cloud | null;
  engine: SyncEngine;
  data: DataRepository;
  bus: ChangeBus;
  now: () => number;
  isOnline: () => Promise<boolean>;
  /** After local data is erased (e.g. clear the rest timer). */
  onWiped?: () => Promise<void> | void;
  /** Delay before syncing local changes. */
  changeDelayMs?: number;
  intervalMs?: number;
};

export const RETRY_BASE_MS = 5_000;
export const RETRY_MAX_MS = 5 * 60_000;
const SYNCED = new Set<TableName>(SYNC_TABLES.map((s) => s.local));

export function retryDelay(failures: number): number {
  return Math.min(RETRY_MAX_MS, RETRY_BASE_MS * 2 ** Math.max(0, failures - 1));
}

export function createCloudController(deps: CloudControllerDeps) {
  const { cloud, engine, data, bus, now, isOnline } = deps;
  const changeDelay = deps.changeDelayMs ?? 15_000;
  const intervalMs = deps.intervalMs ?? 5 * 60_000;

  const store: StoreApi<AccountState> = createStore<AccountState>(() => ({
    configured: Boolean(cloud),
    ready: !cloud,
    user: null,
    conflict: false,
    status: 'off',
    error: null,
    lastSyncAt: null,
  }));
  const set = (patch: Partial<AccountState>) => store.setState(patch);

  let running: Promise<void> | null = null;
  let again = false;
  let failures = 0;
  let retryTimer: ReturnType<typeof setTimeout> | null = null;
  let changeTimer: ReturnType<typeof setTimeout> | null = null;
  let interval: ReturnType<typeof setInterval> | null = null;
  let active = true;
  let syncing = false;
  const cleanups: (() => void)[] = [];

  const clearTimers = () => {
    if (retryTimer) clearTimeout(retryTimer);
    if (changeTimer) clearTimeout(changeTimer);
    retryTimer = changeTimer = null;
  };

  const canSync = () => {
    const s = store.getState();
    return Boolean(cloud && s.user && !s.conflict);
  };

  function scheduleChangeSync() {
    if (!canSync()) return;
    if (changeTimer) clearTimeout(changeTimer);
    changeTimer = setTimeout(() => {
      changeTimer = null;
      void api.requestSync('local-change');
    }, changeDelay);
  }

  function startInterval() {
    if (interval || !canSync() || !active) return;
    interval = setInterval(() => void api.requestSync('interval'), intervalMs);
  }
  function stopInterval() {
    if (interval) clearInterval(interval);
    interval = null;
  }

  async function runOnce(): Promise<void> {
    const user = store.getState().user;
    if (!cloud || !user || store.getState().conflict) return;
    if (!(await isOnline())) {
      set({ status: 'offline', error: null });
      return;
    }
    set({ status: 'syncing', error: null });
    syncing = true;
    try {
      await engine.sync(cloud.remote, user.id);
      failures = 0;
      set({ status: 'idle', error: null, lastSyncAt: now() });
    } catch (error) {
      if (error instanceof OwnerMismatchError) {
        set({ conflict: true, status: 'off', error: null });
        return;
      }
      failures += 1;
      const offline = error instanceof CloudError && error.code === 'network';
      set({
        status: offline ? 'offline' : 'error',
        error: error instanceof Error ? error.message : String(error),
      });
      if (retryTimer) clearTimeout(retryTimer);
      retryTimer = setTimeout(() => {
        retryTimer = null;
        void api.requestSync('retry');
      }, retryDelay(failures));
    } finally {
      syncing = false;
    }
  }

  async function afterSignIn(user: CloudUser): Promise<{ conflict: boolean }> {
    const owner = await engine.owner();
    const conflict = Boolean(owner && owner !== user.id);
    set({ user, conflict, status: conflict ? 'off' : 'idle', error: null });
    if (!conflict) {
      startInterval();
      void api.requestSync('sign-in');
    }
    return { conflict };
  }

  async function signedOutLocally() {
    clearTimers();
    stopInterval();
    failures = 0;
    set({ user: null, conflict: false, status: 'off', error: null });
  }

  async function wipe() {
    await data.wipe();
    await deps.onWiped?.();
  }

  const api = {
    store,

    /** Restores the stored session and starts syncing. Safe to call once at startup. */
    async init() {
      if (!cloud) return;
      cleanups.push(
        bus.subscribe((tables) => {
          if (syncing) return; // the sync's own writes
          for (const t of tables) {
            if (SYNCED.has(t)) {
              scheduleChangeSync();
              return;
            }
          }
        }),
      );
      cleanups.push(
        cloud.auth.onChange((user) => {
          const current = store.getState().user;
          if (!user && current) void signedOutLocally();
        }),
      );
      try {
        const user = await cloud.auth.currentUser();
        set({ ready: true });
        if (user) await afterSignIn(user);
      } catch {
        set({ ready: true });
      }
    },

    async signIn(email: string, password: string) {
      if (!cloud) throw new CloudError('Cloud sync is not set up in this build.', 'disabled');
      const user = await cloud.auth.signIn(email.trim(), password);
      return afterSignIn(user);
    },

    async signUp(email: string, password: string) {
      if (!cloud) throw new CloudError('Cloud sync is not set up in this build.', 'disabled');
      const result = await cloud.auth.signUp(email.trim(), password);
      if (result.user) return { needsConfirmation: false, ...(await afterSignIn(result.user)) };
      return { needsConfirmation: result.needsConfirmation, conflict: false };
    },

    /** Finishes an email link (confirmation or password reset) that signs the user in. */
    async completeLink(code: string) {
      if (!cloud) throw new CloudError('Cloud sync is not set up in this build.', 'disabled');
      const user = await cloud.auth.exchangeCode(code);
      return afterSignIn(user);
    },

    /**
     * Resolves a conflict: 'erase' deletes this device's data and downloads the account's;
     * 'merge' uploads this device's data into the signed-in account.
     */
    async resolveConflict(choice: 'erase' | 'merge') {
      const user = store.getState().user;
      if (!user) return;
      if (choice === 'erase') await wipe();
      else await engine.unlink();
      set({ conflict: false });
      startInterval();
      await api.requestSync('sign-in');
    },

    /** Signs out on this device. keepData=false erases the user's data from the device. */
    async signOut(keepData: boolean) {
      if (!cloud) return;
      // Upload pending changes first so nothing is lost (best effort).
      if (keepData === false && canSync()) await api.requestSync('manual').catch(() => undefined);
      await cloud.auth.signOut();
      await signedOutLocally();
      if (!keepData) await wipe();
    },

    /** Deletes the account and its cloud data. eraseDevice also erases this device. */
    async deleteAccount(eraseDevice: boolean) {
      if (!cloud) return;
      await cloud.auth.deleteAccount();
      await signedOutLocally();
      if (eraseDevice) await wipe();
      else await engine.unlink(); // keep the data as local-only data
    },

    async updatePassword(password: string) {
      if (!cloud) throw new CloudError('Cloud sync is not set up in this build.', 'disabled');
      await cloud.auth.updatePassword(password);
    },

    async sendPasswordReset(email: string) {
      if (!cloud) throw new CloudError('Cloud sync is not set up in this build.', 'disabled');
      await cloud.auth.sendPasswordReset(email.trim());
    },

    /** Runs a sync now (or right after the current one). Never throws. */
    requestSync(_reason: SyncReason): Promise<void> {
      if (!canSync()) return Promise.resolve();
      if (running) {
        again = true;
        return running;
      }
      if (retryTimer && _reason !== 'retry' && _reason !== 'manual') {
        // Backing off after a failure: let the retry timer decide, unless the user asked.
        return Promise.resolve();
      }
      if (retryTimer) {
        clearTimeout(retryTimer);
        retryTimer = null;
      }
      running = (async () => {
        do {
          again = false;
          await runOnce();
        } while (again && store.getState().status === 'idle');
        // Changes made during the run are uploaded after the usual pause.
        if (store.getState().status === 'idle' && (await engine.pendingCount()) > 0) {
          scheduleChangeSync();
        }
      })().finally(() => {
        running = null;
      });
      return running;
    },

    /** App moved to the foreground (true) or background (false). */
    setAppActive(next: boolean) {
      active = next;
      cloud?.auth.setActive(next);
      if (next) {
        startInterval();
        void api.requestSync('foreground');
      } else {
        stopInterval();
      }
    },

    /** Connectivity changed. */
    setOnline(online: boolean) {
      if (online && store.getState().status === 'offline') {
        failures = 0;
        if (retryTimer) clearTimeout(retryTimer);
        retryTimer = null;
        void api.requestSync('network');
      } else if (!online && canSync()) {
        set({ status: 'offline' });
      }
    },

    dispose() {
      clearTimers();
      stopInterval();
      for (const c of cleanups.splice(0)) c();
    },
  };
  return api;
}

export type CloudController = ReturnType<typeof createCloudController>;
