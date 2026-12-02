import { z } from 'zod';

import { ALARM_SETTINGS_KEY, parseAlarmSettings } from '@/core/alarm/alarmSettings';
import type { Repositories } from '@/data/repositories';
import type { RestNotifier } from '@/features/workout/restTimerStore';
import {
  REST_ALARM_ID,
  REST_SNOOZE_SECONDS,
  alarm as deviceAlarm,
  alarmNotificationId,
  parseAlarmNotificationId,
  type AlarmService,
} from '@/services/alarm';
import { feedback } from '@/services/feedback';
import { cancelRestNotification, scheduleRestNotification } from '@/services/restNotifications';

type Deps = {
  alarm?: AlarmService;
  notifications?: {
    schedule: typeof scheduleRestNotification;
    cancel: typeof cancelRestNotification;
  };
  chime?: typeof feedback.restComplete;
};

/**
 * Real device notifier. With "Rest timer → alarm" on (Android app), the end of a rest rings as
 * an alarm (Stop / Snooze, lock screen); otherwise, or if the phone refuses exact alarms, a
 * notification, honouring the rest-timer sound / haptics preferences.
 */
export function createDeviceNotifier(repositories: Repositories, deps: Deps = {}): RestNotifier {
  const alarm = deps.alarm ?? deviceAlarm;
  const notifications = deps.notifications ?? {
    schedule: scheduleRestNotification,
    cancel: cancelRestNotification,
  };
  const chime = deps.chime ?? feedback.restComplete;
  const prefs = async () => (await repositories.profile.get()).trainingPrefs;
  const alarmSettings = async () =>
    parseAlarmSettings(await repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown()));
  // The running rest rings as an alarm: the alarm is the alert, so no in-app chime as well.
  let ringsAsAlarm = false;

  return {
    async schedule(endsAt) {
      if (alarm.available) {
        const settings = await alarmSettings();
        if (settings.restTimer) {
          const scheduled = await alarm
            .schedule(
              {
                id: REST_ALARM_ID,
                at: endsAt,
                title: 'Rest is over',
                body: 'Time for your next set.',
                snoozeSeconds: REST_SNOOZE_SECONDS,
              },
              settings,
            )
            .catch((error: unknown) => {
              console.warn('Rest alarm failed; using a notification', error);
              return false;
            });
          if (scheduled) {
            ringsAsAlarm = true;
            return alarmNotificationId(REST_ALARM_ID);
          }
        }
      }
      ringsAsAlarm = false;
      const p = await prefs();
      return notifications.schedule(endsAt, p.restTimerSound);
    },
    async cancel(id) {
      const alarmId = parseAlarmNotificationId(id);
      if (alarmId) await alarm.cancel(alarmId);
      else await notifications.cancel(id);
    },
    alertNow() {
      if (ringsAsAlarm) return;
      prefs()
        .then((p) => chime({ sound: p.restTimerSound, haptics: p.restTimerHaptics }))
        .catch((error) => console.warn('Rest alert failed', error));
    },
    async pending() {
      // A snoozed rest alarm: the rest timer shows it counting down again.
      const scheduled = await alarm.scheduledAt(REST_ALARM_ID);
      if (!scheduled) return null;
      ringsAsAlarm = true;
      return { id: alarmNotificationId(REST_ALARM_ID), endsAt: scheduled.at };
    },
  };
}
