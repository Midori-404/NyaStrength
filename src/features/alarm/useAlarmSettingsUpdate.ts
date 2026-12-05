import { DEFAULT_ALARM_SETTINGS, type AlarmSettings } from '@/core/alarm/alarmSettings';
import { useAlarmSettings, useSaveAlarmSettings } from '@/data/queries/alarm';
import { useServices } from '@/features/boot/ServicesProvider';
import { toast } from '@/ui';

/**
 * The alarm settings and a save that also re-sets reminder alarms (they carry the tone,
 * vibration and snooze) whenever reminders ring as alarms.
 */
export function useAlarmSettingsUpdate() {
  const settings = useAlarmSettings().data ?? DEFAULT_ALARM_SETTINGS;
  const save = useSaveAlarmSettings();
  const { reminders } = useServices();
  const update = (patch: Partial<AlarmSettings>) => {
    const next = { ...settings, ...patch };
    save.mutate(next, {
      onError: (e) => toast.error(e),
      onSuccess: () => {
        if (settings.reminders || next.reminders) {
          reminders.rescheduleAll().catch((e: unknown) => toast.error(e));
        }
      },
    });
    return next;
  };
  return { settings, update };
}
