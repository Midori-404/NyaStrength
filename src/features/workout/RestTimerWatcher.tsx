import { useEffect } from 'react';
import { AppState } from 'react-native';

import { useRestTimer, useServices } from '@/features/boot/ServicesProvider';

/**
 * Invisible component mounted once: ticks while a rest timer runs (so it can alert in-app),
 * and reconciles silently when the app returns from the background.
 */
export function RestTimerWatcher() {
  const { restTimer } = useServices();
  const running = useRestTimer((s) => s.state.status === 'running');

  useEffect(() => {
    if (!running) return;
    const handle = setInterval(() => void restTimer.getState().tick(), 250);
    return () => clearInterval(handle);
  }, [running, restTimer]);

  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') void restTimer.getState().reconcile();
    });
    return () => sub.remove();
  }, [restTimer]);

  return null;
}
