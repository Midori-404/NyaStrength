import { useEffect } from 'react';

import { useServices } from '@/features/boot/ServicesProvider';

/**
 * At startup, re-creates reminder notifications so they match the saved reminders (e.g.
 * after an app update or a restore). Never asks for permission by itself.
 */
export function ReminderWatcher() {
  const { reminders } = useServices();
  useEffect(() => {
    if (!reminders.available) return;
    reminders.rescheduleAll().catch((error: unknown) => console.warn('Reminders', error));
  }, [reminders]);
  return null;
}
