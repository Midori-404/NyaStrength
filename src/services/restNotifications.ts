/**
 * Local notifications for the rest timer (works with the app backgrounded or closed).
 * Permission is requested the first time a rest timer starts, never at launch.
 */
import * as Notifications from 'expo-notifications';
import { Platform } from 'react-native';

const CHANNEL_ID = 'rest-timer';
const REST_KIND = 'rest-timer';

let initialised = false;
let permission: 'unknown' | 'granted' | 'denied' = 'unknown';

/** Call once at startup: decides how notifications behave while the app is open. */
export function initNotifications() {
  if (initialised || Platform.OS === 'web') return;
  initialised = true;
  Notifications.setNotificationHandler({
    handleNotification: async (notification) => {
      // In the foreground the rest timer alerts in-app; don't show a duplicate banner.
      const isRest = notification.request.content.data?.kind === REST_KIND;
      return {
        shouldShowBanner: !isRest,
        shouldShowList: !isRest,
        shouldPlaySound: !isRest,
        shouldSetBadge: false,
      };
    },
  });
  if (Platform.OS === 'android') {
    Notifications.setNotificationChannelAsync(CHANNEL_ID, {
      name: 'Rest timer',
      // eslint-disable-next-line import/namespace -- re-exported enum the import plugin cannot follow; tsc verifies it
      importance: Notifications.AndroidImportance.HIGH,
      sound: 'default',
      vibrationPattern: [0, 250, 150, 250],
    }).catch((error) => console.warn('Notification channel failed', error));
    Notifications.setNotificationChannelAsync('workout-reminders', {
      name: 'Workout reminders',
      // eslint-disable-next-line import/namespace -- re-exported enum the import plugin cannot follow; tsc verifies it
      importance: Notifications.AndroidImportance.DEFAULT,
      sound: 'default',
    }).catch((error) => console.warn('Notification channel failed', error));
  }
}

/**
 * Whether notifications are allowed. ask=true shows the system prompt if the user hasn't
 * decided yet. After a refusal the prompt is not shown again unless askAgain is set (an
 * explicit action such as saving a reminder) and the system still allows asking.
 */
export async function notificationPermission(ask = true, askAgain = false): Promise<boolean> {
  if (Platform.OS === 'web') return false;
  if (permission === 'granted') return true;
  if (permission === 'denied' && !askAgain) return false;
  try {
    const current = await Notifications.getPermissionsAsync();
    if (current.granted) {
      permission = 'granted';
      return true;
    }
    if (!ask || !current.canAskAgain) {
      if (!current.canAskAgain) permission = 'denied';
      return false;
    }
    const status = await Notifications.requestPermissionsAsync();
    permission = status.granted ? 'granted' : 'denied';
  } catch {
    permission = 'denied';
  }
  return permission === 'granted';
}

const ensurePermission = () => notificationPermission(true, false);

export async function scheduleRestNotification(
  endsAt: number,
  playSound: boolean,
): Promise<string | null> {
  if (!(await ensurePermission())) return null;
  return Notifications.scheduleNotificationAsync({
    content: {
      title: 'Rest is over',
      body: 'Time for your next set.',
      sound: playSound ? 'default' : false,
      data: { kind: REST_KIND },
    },
    trigger: {
      type: Notifications.SchedulableTriggerInputTypes.DATE,
      date: endsAt,
      channelId: CHANNEL_ID,
    },
  });
}

export async function cancelRestNotification(id: string): Promise<void> {
  if (Platform.OS === 'web') return;
  await Notifications.cancelScheduledNotificationAsync(id);
}
