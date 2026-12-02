/**
 * Rest timer controller: pure timer state machine + persistence + side effects.
 *
 *  - State is persisted to SQLite (app_kv) on every change → survives app kill / reboot.
 *  - A local notification is scheduled for the absolute end time → the user is alerted even
 *    when the app is in the background or closed (subject to OS notification permissions).
 *  - While the app is open, `tick()` detects expiry and plays the in-app alert (sound/haptics);
 *    the foreground notification is suppressed so the user is not alerted twice.
 */
import { z } from 'zod';
import { createStore, type StoreApi } from 'zustand/vanilla';

import {
  IDLE,
  addTime,
  isExpired,
  pauseTimer,
  restTimerStateSchema,
  restoreTimer,
  resumeTimer,
  startTimer,
  type RestTimerState,
} from '@/core/timer/restTimer';

export const REST_TIMER_KEY = 'rest-timer';

export type RestNotifier = {
  /** Schedule an alert at `endsAt`; returns an id to cancel, or null if unavailable. */
  schedule(endsAt: number): Promise<string | null>;
  cancel(id: string): Promise<void>;
  /** In-app alert when the timer ends while the app is open. */
  alertNow(): void;
  /**
   * An alert scheduled outside the app that the timer should show, such as a snoozed rest alarm
   * (Snooze = more rest). Null when there is none.
   */
  pending?(): Promise<{ id: string; endsAt: number } | null>;
};

export type RestTimerKv = {
  get<T>(key: string, schema: z.ZodType<T>): Promise<T | null>;
  set(key: string, value: unknown): Promise<void>;
};

const persistedSchema = z.object({
  state: restTimerStateSchema,
  notificationId: z.string().nullable(),
});

export type RestTimerStoreState = {
  state: RestTimerState;
  hydrated: boolean;
  hydrate(): Promise<void>;
  start(seconds: number): Promise<void>;
  add(seconds: number): Promise<void>;
  pause(): Promise<void>;
  resume(): Promise<void>;
  skip(): Promise<void>;
  /** Call periodically while the app is in the foreground. */
  tick(): Promise<void>;
  /**
   * On returning to the foreground (or an alarm stopping): clear an expired timer WITHOUT
   * alerting again, and pick up a snoozed rest alarm.
   */
  reconcile(): Promise<void>;
};

export function createRestTimerStore(deps: {
  kv: RestTimerKv;
  notifier: RestNotifier;
  now?: () => number;
}): StoreApi<RestTimerStoreState> {
  const now = deps.now ?? Date.now;
  let notificationId: string | null = null;
  // Serialise side effects so rapid taps (+15, +15, skip) apply in order.
  let chain: Promise<void> = Promise.resolve();
  const serial = (task: () => Promise<void>) => {
    chain = chain.then(task, task);
    return chain;
  };

  return createStore<RestTimerStoreState>((set, get) => {
    async function commit(next: RestTimerState) {
      set({ state: next });
      // Save the timer first: scheduling its alert takes a moment, and an app killed (or a web
      // page reloaded) right after a set must still have its rest. The old alert id is kept
      // until it is cancelled below.
      await deps.kv.set(REST_TIMER_KEY, { state: next, notificationId });
      if (notificationId) {
        const old = notificationId;
        notificationId = null;
        await deps.notifier.cancel(old).catch(() => undefined);
      }
      if (next.status === 'running') {
        notificationId = await deps.notifier.schedule(next.endsAt).catch(() => null);
      }
      await deps.kv.set(REST_TIMER_KEY, { state: next, notificationId });
    }

    /** While idle, show a pending outside alert (a snoozed alarm) as a running rest. */
    async function adoptPending() {
      if (get().state.status !== 'idle' || !deps.notifier.pending) return;
      const pending = await deps.notifier.pending().catch(() => null);
      const t = now();
      if (!pending || pending.endsAt <= t) return;
      const next: RestTimerState = {
        status: 'running',
        startedAt: t,
        endsAt: pending.endsAt,
        durationMs: pending.endsAt - t,
      };
      notificationId = pending.id; // already scheduled: don't schedule it again
      set({ state: next });
      await deps.kv.set(REST_TIMER_KEY, { state: next, notificationId });
    }

    return {
      state: IDLE,
      hydrated: false,
      hydrate: () =>
        serial(async () => {
          const saved = await deps.kv.get(REST_TIMER_KEY, persistedSchema);
          notificationId = saved?.notificationId ?? null;
          const restored = restoreTimer(saved?.state ?? null, now());
          set({ state: restored, hydrated: true });
          if (restored.status === 'idle' && saved?.state.status !== 'idle' && saved) {
            // Expired while the app was closed: its alert was delivered, so don't cancel it
            // (a rest alarm reuses its id when snoozed). Clean up silently.
            notificationId = null;
            await commit(IDLE);
          }
          await adoptPending();
        }),
      start: (seconds) => serial(() => commit(startTimer(seconds, now()))),
      add: (seconds) => serial(() => commit(addTime(get().state, seconds, now()))),
      pause: () => serial(() => commit(pauseTimer(get().state, now()))),
      resume: () => serial(() => commit(resumeTimer(get().state, now()))),
      skip: () => serial(() => commit(IDLE)),
      tick: () =>
        serial(async () => {
          if (!isExpired(get().state, now())) return;
          // The scheduled notification fires at the same moment; it is suppressed in the
          // foreground, so the in-app alert is the single signal.
          notificationId = null;
          await commit(IDLE);
          deps.notifier.alertNow();
        }),
      reconcile: () =>
        serial(async () => {
          if (isExpired(get().state, now())) {
            notificationId = null; // already delivered by the OS
            await commit(IDLE);
          }
          await adoptPending();
        }),
    };
  });
}
