import type { Repositories } from '@/data/repositories';
import type { RestNotifier } from '@/features/workout/restTimerStore';
import { feedback } from '@/services/feedback';
import { cancelRestNotification, scheduleRestNotification } from '@/services/restNotifications';

/** Real device notifier: honours the user's rest-timer sound / haptics preferences. */
export function createDeviceNotifier(repositories: Repositories): RestNotifier {
  const prefs = async () => (await repositories.profile.get()).trainingPrefs;
  return {
    async schedule(endsAt) {
      const p = await prefs();
      return scheduleRestNotification(endsAt, p.restTimerSound);
    },
    cancel: cancelRestNotification,
    alertNow() {
      prefs()
        .then((p) =>
          feedback.restComplete({ sound: p.restTimerSound, haptics: p.restTimerHaptics }),
        )
        .catch((error) => console.warn('Rest alert failed', error));
    },
  };
}
