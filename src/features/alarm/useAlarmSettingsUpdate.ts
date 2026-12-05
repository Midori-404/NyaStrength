import { DEFAULT_ALARM_SETTINGS, type AlarmSettings } from '@/core/alarm/alarmSettings';
import { useAlarmSettings, useSaveAlarmSettings } from '@/data/queries/alarm';
import { useServices } from '@/features/boot/ServicesProvider';
import { toast } from '@/ui';

/**
 * The alarm settings and a save of a change. Reminder alarms carry the tone, vibration and
 * snooze, so they are set again after any change while reminders ring as alarms.
 * Returns the settings as they will be (for an immediate preview).
 */
export function useAlarmSettingsUpdate() {
  const settings = useAlarmSettings().data ?? DEFAULT_ALARM_SETTINGS;
  const save = useSaveAlarmSettings();
  const { reminders } = useServices();

  const update = (patch: Partial<AlarmSettings>): AlarmSettings => {
    save.mutate(patch, {
      onError: (e) => toast.error(e),
      onSuccess: (stored) => {
        if (stored.reminders || patch.reminders === false) {
          reminders.rescheduleAll().catch((e: unknown) => toast.error(e));
        }
      },
    });
    return { ...settings, ...patch };
  };
  return { settings, update };
}
