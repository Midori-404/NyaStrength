import { router, usePathname } from 'expo-router';
import { useEffect, useRef } from 'react';
import { AppState } from 'react-native';

import { idleLabel } from '@/core/session/idle';
import { formatDurationLong } from '@/core/session/session';
import { useServices } from '@/features/boot/ServicesProvider';
import { toast } from '@/ui';
import { finishIfIdle } from './idleFinish';

const CHECK_EVERY_MS = 60_000;

/**
 * Invisible component mounted once: finishes a forgotten workout after the idle time chosen
 * in Profile → Workout. Checks every minute while the app is open and whenever it returns to
 * the foreground (the app can't run while closed, but the saved end time is the same: the
 * workout's last activity).
 */
export function IdleWorkoutWatcher({ now = Date.now }: { now?: () => number }) {
  const { repositories, restTimer } = useServices();
  const pathname = usePathname();
  const onWorkout = useRef(pathname);
  useEffect(() => {
    onWorkout.current = pathname;
  }, [pathname]);

  useEffect(() => {
    let running = false;
    const check = async () => {
      if (running) return;
      running = true;
      try {
        const done = await finishIfIdle(repositories, now());
        if (!done) return;
        await restTimer.getState().skip();
        const { summary, idleMinutes } = done;
        const message = `${summary.name} was finished after ${idleLabel(idleMinutes)} without activity. Saved as ${formatDurationLong(summary.durationMs)}.`;
        if (onWorkout.current === '/session/active') {
          // On the workout screen: show what was saved instead of an empty workout.
          toast.show(message);
          router.replace({ pathname: '/session/[id]/summary', params: { id: summary.id } });
        } else {
          toast.show(message, {
            action: {
              label: 'View',
              onPress: () => router.push({ pathname: '/history/[id]', params: { id: summary.id } }),
            },
          });
        }
      } catch (error) {
        console.warn('Idle workout check failed', error);
      } finally {
        running = false;
      }
    };
    void check();
    const timer = setInterval(() => void check(), CHECK_EVERY_MS);
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') void check();
    });
    return () => {
      clearInterval(timer);
      sub.remove();
    };
  }, [repositories, restTimer, now]);

  return null;
}
