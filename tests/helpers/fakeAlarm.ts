/**
 * Stand-in for the native NyaAlarm module (Android): keeps scheduled alarms, lets a test fire
 * one, and implements Stop / Snooze and change events the way the Kotlin side does.
 *
 * In a jest.mock factory (hoisted above imports), require it there:
 *   jest.mock('…/modules/nya-alarm', () => {
 *     const fake = require('…/tests/helpers/fakeAlarm').createFakeAlarm();
 *     return { NyaAlarm: fake.native, __fake: fake };
 *   });
 */
import { nextOccurrence } from '../../src/core/reminders/reminders';
import type {
  AlarmChange,
  AlarmPermissions,
  AlarmSpec,
  NyaAlarmModule,
} from '../../modules/nya-alarm';

type Scheduled = AlarmSpec & { snoozed: boolean };

export function createFakeAlarm(options: { now?: () => number } = {}) {
  const now = options.now ?? Date.now;
  const scheduled = new Map<string, Scheduled>();
  const listeners = new Set<(change: AlarmChange) => void>();
  const state = {
    testRinging: false,
    ringing: null as Scheduled | null,
    permissions: {
      exactAlarms: true,
      fullScreen: true,
      notifications: true,
      batteryUnrestricted: true,
    } as AlarmPermissions,
  };
  const emit = () => {
    const change = {
      ringingId: state.ringing?.id ?? null,
      title: state.ringing?.title ?? null,
      snoozeSeconds: state.ringing?.snoozeSeconds ?? 0,
    };
    for (const l of [...listeners]) l(change);
  };
  const stopScheduled = () => {
    if (!state.ringing) return;
    state.ringing = null;
    emit();
  };

  const native: NyaAlarmModule = {
    getCapabilitiesAsync: jest.fn(async () => ({
      hasVibrator: true,
      hasAmplitudeControl: true,
      alarmVolume: 5,
      alarmVolumeMax: 7,
      defaultToneTitle: 'Morning Glory',
      isRinging: state.testRinging || state.ringing !== null,
    })),
    getTonesAsync: jest.fn(async () => [
      { uri: 'content://media/internal/audio/1', title: 'Argon', kind: 'alarm' as const },
      { uri: 'content://media/internal/audio/2', title: 'Helium', kind: 'alarm' as const },
      { uri: 'content://media/internal/audio/9', title: 'Pixel Ring', kind: 'ringtone' as const },
    ]),
    startRingingAsync: jest.fn(async () => {
      state.testRinging = true;
    }),
    stopRingingAsync: jest.fn(async () => {
      state.testRinging = false;
      stopScheduled();
    }),
    snoozeAsync: jest.fn(async () => {
      const r = state.ringing;
      if (!r) return;
      if ((r.snoozeSeconds ?? 0) > 0) {
        // A weekly alarm keeps its schedule; its snooze is a separate one-off alarm.
        const id = r.repeatWeekdays ? `${r.id}:snooze` : r.id;
        scheduled.set(id, {
          ...r,
          id,
          triggerAtMillis: now() + (r.snoozeSeconds ?? 0) * 1000,
          snoozed: true,
          repeatWeekdays: 0,
        });
      }
      stopScheduled();
    }),
    isRinging: () => state.testRinging || state.ringing !== null,
    getRingingAlarmId: () => state.ringing?.id ?? null,
    scheduleAlarmAsync: jest.fn(async (spec: AlarmSpec) => {
      if (state.ringing?.id === spec.id) stopScheduled();
      if (!state.permissions.exactAlarms) return false;
      scheduled.set(spec.id, { ...spec, snoozed: false });
      return true;
    }),
    cancelAlarmAsync: jest.fn(async (id: string) => {
      scheduled.delete(id);
      scheduled.delete(`${id}:snooze`);
      if (state.ringing?.id === id) stopScheduled();
    }),
    getScheduledAlarmsAsync: jest.fn(async () =>
      [...scheduled.values()].map((a) => ({
        id: a.id,
        triggerAtMillis: a.triggerAtMillis,
        snoozed: a.snoozed,
      })),
    ),
    getPermissionsAsync: jest.fn(async () => ({ ...state.permissions })),
    openSettingsAsync: jest.fn(async () => true),
    addListener: (_event, listener) => {
      listeners.add(listener);
      return { remove: () => void listeners.delete(listener) };
    },
  };

  return {
    native,
    state,
    scheduled,
    /** AlarmManager fires the alarm: it starts ringing. */
    fire(id: string) {
      const alarm = scheduled.get(id);
      if (!alarm) throw new Error(`No alarm ${id} scheduled`);
      scheduled.delete(id);
      if (alarm.repeatWeekdays) {
        // The phone sets a weekly alarm's next time itself.
        const next = nextOccurrence(
          {
            weekdays: alarm.repeatWeekdays,
            hour: alarm.repeatHour ?? 0,
            minute: alarm.repeatMinute ?? 0,
          },
          Math.max(now(), alarm.triggerAtMillis),
        );
        if (next !== null) scheduled.set(id, { ...alarm, triggerAtMillis: next });
      }
      state.ringing = alarm;
      emit();
    },
    listenerCount: () => listeners.size,
    reset() {
      scheduled.clear();
      state.testRinging = false;
      state.ringing = null;
      state.permissions = {
        exactAlarms: true,
        fullScreen: true,
        notifications: true,
        batteryUnrestricted: true,
      };
      jest.clearAllMocks();
    },
  };
}

export type FakeAlarm = ReturnType<typeof createFakeAlarm>;
