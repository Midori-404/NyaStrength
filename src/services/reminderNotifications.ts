/**
 * Weekly workout reminders as local notifications (iOS / Android).
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

import { expoWeekdays } from '@/core/reminders/reminders';
import type { ReminderScheduler } from '@/features/reminders/reminderService';
import { notificationPermission } from './restNotifications';

export const REMINDER_CHANNEL_ID = 'workout-reminders';

export function createDeviceReminderScheduler(): ReminderScheduler {
  if (Platform.OS === 'web') {
    return { available: false, schedule: async () => null, cancel: async () => undefined };
  }
  return {
    available: true,
    async schedule(reminder, content, { askPermission }) {
      if (!(await notificationPermission(askPermission, askPermission))) return null;
      const ids: string[] = [];
      try {
        for (const weekday of expoWeekdays(reminder.weekdays)) {
          ids.push(
            await Notifications.scheduleNotificationAsync({
              content: { ...content, sound: 'default', data: { kind: 'workout-reminder' } },
              trigger: {
                type: Notifications.SchedulableTriggerInputTypes.WEEKLY,
                weekday,
                hour: reminder.hour,
                minute: reminder.minute,
                channelId: REMINDER_CHANNEL_ID,
              },
            }),
          );
        }
      } catch (error) {
        // Don't leave half a schedule behind.
        await Promise.all(ids.map((id) => Notifications.cancelScheduledNotificationAsync(id)));
        throw error;
      }
      return ids;
    },
    async cancel(ids) {
      await Promise.all(
        ids.map((id) => Notifications.cancelScheduledNotificationAsync(id).catch(() => undefined)),
      );
    },
  };
}
