import { StyleSheet, View } from 'react-native';

import type { TrainingPreferences } from '@/core/domain/settings';
import { E1RM_FORMULA_LABELS } from '@/core/e1rm/e1rm';
import { useProfile, useUpdateProfile } from '@/data/queries/profile';
import { useRepositories } from '@/data/RepositoryProvider';
import { formatDuration } from '@/features/workout/format';
import { Card, SegmentedControl, Stepper, SwitchRow, Text, colors, spacing, toast } from '@/ui';

export function TrainingSettings() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const repos = useRepositories();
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
      />
      <SwitchRow
        title="Progression suggestions"
        subtitle="Suggest the next weight or reps from your logged sets"
        value={p.suggestionsEnabled}
        onChange={(v) =>
          update.mutate({ suggestionsEnabled: v }, { onError: (e) => toast.error(e) })
        }
        testID="suggestions-switch"
      />
      <View style={styles.block}>
        <Text>Estimated 1RM formula</Text>
        <Text variant="bodySmall" tone="secondary">
          {E1RM_FORMULA_LABELS[p.e1rmFormula].formula}. Records are recalculated when you change it.
        </Text>
        <SegmentedControl
          accessibilityLabel="Estimated 1RM formula"
          segments={[
            { value: 'epley', label: 'Epley' },
            { value: 'brzycki', label: 'Brzycki' },
          ]}
          value={p.e1rmFormula}
          onChange={(f) =>
            update.mutate(
              { e1rmFormula: f },
              {
                onSuccess: () => repos.records.rebuildAll().catch(toast.error),
                onError: (e) => toast.error(e),
              },
            )
          }
        />
      </View>
      <View style={styles.block}>
        <Text>Week starts on</Text>
        <SegmentedControl
          accessibilityLabel="Week starts on"
          segments={[
            { value: '1', label: 'Monday' },
            { value: '0', label: 'Sunday' },
            { value: '6', label: 'Saturday' },
          ]}
          value={String(p.weekStartsOn) as '0' | '1' | '6'}
          onChange={(v) =>
            update.mutate(
              { weekStartsOn: Number(v) as 0 | 1 | 6 },
              {
                // Weekly streak badges depend on the week boundary.
                onSuccess: () => repos.records.rebuildAll().catch(toast.error),
                onError: (e) => toast.error(e),
              },
            )
          }
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  rest: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, padding: spacing.lg },
  block: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  flex: { flex: 1, gap: 2 },
});
