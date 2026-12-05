import { useQuery } from '@tanstack/react-query';

import { VIBRATION_LABELS, VIBRATION_STRENGTHS } from '@/core/alarm/alarmSettings';
import { useAlarmSettingsUpdate } from '@/features/alarm/useAlarmSettingsUpdate';
import { alarm } from '@/services/alarm';
import { Card, Screen, SectionHeader, SegmentedControl, SwitchRow, Text } from '@/ui';

/** Alarm sound & vibration → Vibration. */
export default function AlarmVibrationScreen() {
  const { settings, update } = useAlarmSettingsUpdate();
  const caps = useQuery({
    queryKey: ['alarm', 'capabilities'],
    queryFn: () => alarm.capabilities(),
    enabled: alarm.available,
  }).data;
  const canVary = caps?.hasVibrator === true && caps.hasAmplitudeControl;

  return (
    <Screen title="Vibration" back testID="alarm-vibration-screen">
      <Card padded={false}>
        <SwitchRow
          title="Vibrate"
          subtitle="Repeating, like an incoming call"
          value={settings.vibrate}
          onChange={(vibrate) => update({ vibrate })}
          divider={false}
          testID="alarm-vibrate"
        />
      </Card>
      {caps?.hasVibrator === false ? (
        <Text variant="caption" tone="tertiary">
          This phone has no vibration motor.
        </Text>
      ) : null}
      {settings.vibrate && canVary ? (
        <>
          <SectionHeader title="Strength" />
          <SegmentedControl
            segments={VIBRATION_STRENGTHS.map((v) => ({ value: v, label: VIBRATION_LABELS[v] }))}
            value={settings.vibrationStrength}
            onChange={(vibrationStrength) => update({ vibrationStrength })}
            accessibilityLabel="Vibration strength"
            testID="alarm-strength"
          />
        </>
      ) : settings.vibrate && caps?.hasVibrator ? (
        <Text variant="caption" tone="tertiary">
          This phone vibrates at one strength.
        </Text>
      ) : null}
    </Screen>
  );
}
