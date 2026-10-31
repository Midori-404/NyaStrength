import { StyleSheet, View } from 'react-native';

import type { TrainingPreferences } from '@/core/domain/settings';
import { useProfile, useUpdateProfile } from '@/data/queries/profile';
import { formatDuration } from '@/features/workout/format';
import { Card, Stepper, SwitchRow, Text, spacing, toast } from '@/ui';

export function TrainingSettings() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const p = profile.data;
  if (!p) return null;
  const prefs = p.trainingPrefs;
  const setPref = (patch: Partial<TrainingPreferences>) =>
    update.mutate({ trainingPrefs: { ...prefs, ...patch } }, { onError: (e) => toast.error(e) });

  return (
    <Card padded={false}>
      <View style={styles.rest}>
        <View style={styles.flex}>
          <Text>Default rest time</Text>
          <Text variant="bodySmall" tone="secondary">
            Used when an exercise has no rest time of its own
          </Text>
        </View>
        <Stepper
          label="Default rest time"
          value={p.defaultRestSeconds}
          step={15}
          min={15}
          max={600}
          format={formatDuration}
          onChange={(v) =>
            update.mutate({ defaultRestSeconds: v }, { onError: (e) => toast.error(e) })
          }
          testID="default-rest"
        />
      </View>
      <SwitchRow
        title="Start rest timer automatically"
        subtitle="After each completed set (after each round in supersets)"
        value={prefs.autoStartRestTimer}
        onChange={(v) => setPref({ autoStartRestTimer: v })}
      />
      <SwitchRow
        title="Rest timer sound"
        value={prefs.restTimerSound}
        onChange={(v) => setPref({ restTimerSound: v })}
      />
      <SwitchRow
        title="Vibration"
        subtitle="When the rest ends and when you complete a set"
        value={prefs.restTimerHaptics}
        onChange={(v) => setPref({ restTimerHaptics: v })}
      />
      <SwitchRow
        title="Keep screen on during workouts"
        value={prefs.keepScreenAwake}
        onChange={(v) => setPref({ keepScreenAwake: v })}
      />
      <SwitchRow
        title="Show RIR column"
        subtitle="Reps in reserve"
        value={prefs.showRir}
        onChange={(v) => setPref({ showRir: v })}
      />
      <SwitchRow
        title="Show RPE column"
        subtitle="Rate of perceived exertion"
        value={prefs.showRpe}
        onChange={(v) => setPref({ showRpe: v })}
        divider={false}
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  rest: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  flex: { flex: 1, gap: 2 },
});
