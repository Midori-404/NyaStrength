/**
 * Workout reminders as alarms (Android app, when "Workout reminders" is on in Alarm sound &
 * vibration): one weekly alarm per reminder, which the phone moves to the next chosen day
 * itself after each ring. Otherwise, or when the alarm can't be set, the usual notifications.
 */
import type { AlarmSettings } from '@/core/alarm/alarmSettings';
import { nextOccurrence } from '@/core/reminders/reminders';
import { newId } from '@/lib/ids';
import { alarmNotificationId, parseAlarmNotificationId, type AlarmService } from '@/services/alarm';
import type { ReminderScheduler } from './reminderService';

export function createAlarmReminderScheduler(deps: {
  notifications: ReminderScheduler;
  alarm: AlarmService;
  readSettings: () => Promise<AlarmSettings>;
  /** Shows the notification permission prompt (the alarm's controls live in a notification). */
  askNotifications: () => Promise<boolean>;
  now?: () => number;
}): ReminderScheduler {
  const now = deps.now ?? Date.now;
  const { notifications, alarm } = deps;

  return {
    available: notifications.available || alarm.available,

    async schedule(reminder, content, options) {
      if (alarm.available) {
        const settings = await deps.readSettings();
        const at = nextOccurrence(reminder, now());
        if (settings.reminders && at !== null) {
          if (options.askPermission) await deps.askNotifications();
          const id = `reminder-${newId()}`;
          const scheduled = await alarm
            .schedule(
              {
                id,
                at,
                title: content.title,
                body: content.body,
                snoozeSeconds: settings.reminderSnoozeMinutes * 60,
                repeat: {
                  weekdays: reminder.weekdays,
                  hour: reminder.hour,
                  minute: reminder.minute,
                },
              },
              settings,
            )
            .catch((error: unknown) => {
              console.warn('Reminder alarm failed; using notifications', error);
              return false;
            });
          if (scheduled) return [alarmNotificationId(id)];
        }
      }
      return notifications.schedule(reminder, content, options);
    },

    async cancel(ids) {
      const plain: string[] = [];
      for (const id of ids) {
        const alarmId = parseAlarmNotificationId(id);
        if (alarmId) await alarm.cancel(alarmId);
        else plain.push(id);
      }
      if (plain.length) await notifications.cancel(plain);
    },
  };
}
