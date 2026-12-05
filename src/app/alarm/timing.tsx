import {
  REMINDER_SNOOZE_CHOICES,
  REST_SNOOZE_CHOICES,
  RING_MINUTES_CHOICES,
  formatSeconds,
} from '@/core/alarm/alarmSettings';
import { useAlarmSettingsUpdate } from '@/features/alarm/useAlarmSettingsUpdate';
import { Screen, SectionHeader, SegmentedControl, Text } from '@/ui';

/** A segmented choice between a few numbers. */
function NumberChoice(p: {
  choices: readonly number[];
  value: number;
  label: (n: number) => string;
  onChange: (n: number) => void;
  accessibilityLabel: string;
  testID: string;
}) {
  return (
    <SegmentedControl
      segments={p.choices.map((n) => ({ value: String(n), label: p.label(n) }))}
      value={String(p.value)}
      onChange={(k) => p.onChange(Number(k))}
      accessibilityLabel={p.accessibilityLabel}
      testID={p.testID}
    />
  );
}

/** Alarm sound & vibration → Snooze & duration. */
export default function AlarmTimingScreen() {
  const { settings, update } = useAlarmSettingsUpdate();
  return (
    <Screen title="Snooze & duration" back testID="alarm-timing-screen">
      <SectionHeader title="Rest timer snooze (more rest)" />
      <NumberChoice
        choices={REST_SNOOZE_CHOICES}
        value={settings.restSnoozeSeconds}
        label={formatSeconds}
        onChange={(restSnoozeSeconds) => update({ restSnoozeSeconds })}
        accessibilityLabel="Rest timer snooze"
        testID="alarm-rest-snooze"
      />
      <SectionHeader title="Reminder snooze" />
      <NumberChoice
        choices={REMINDER_SNOOZE_CHOICES}
        value={settings.reminderSnoozeMinutes}
        label={(m) => `${m} min`}
        onChange={(reminderSnoozeMinutes) => update({ reminderSnoozeMinutes })}
        accessibilityLabel="Reminder snooze"
        testID="alarm-reminder-snooze"
      />
      <SectionHeader title="Stop ringing after" />
      <NumberChoice
        choices={RING_MINUTES_CHOICES}
        value={settings.ringMinutes}
        label={(m) => `${m} min`}
        onChange={(ringMinutes) => update({ ringMinutes })}
        accessibilityLabel="Stop ringing after"
        testID="alarm-ring-minutes"
      />
      <Text variant="caption" tone="tertiary">
        Then it goes quiet and leaves a &quot;Missed&quot; notification.
      </Text>
    </Screen>
  );
}
