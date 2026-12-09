import { StyleSheet, View } from 'react-native';

import type { TrainingPreferences } from '@/core/domain/settings';
import { IDLE_FINISH_CHOICES, idleLabel } from '@/core/session/idle';
import { E1RM_FORMULA_LABELS } from '@/core/e1rm/e1rm';
import { useProfile, useUpdateProfile, useUpdateTrainingPrefs } from '@/data/queries/profile';
import { useRepositories } from '@/data/RepositoryProvider';
import { formatDuration } from '@/features/workout/format';
import {
  Card,
  ListRow,
  SectionHeader,
  SegmentedControl,
  Stepper,
  SwitchRow,
  Text,
  colors,
  dialogs,
  spacing,
  toast,
} from '@/ui';

/** Shared: the profile, and a save for training preferences. */
function useTrainingPrefs() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const p = profile.data;
  const save = (patch: Parameters<typeof update.mutate>[0]) =>
    update.mutate(patch, { onError: (e) => toast.error(e) });
  const prefsUpdate = useUpdateTrainingPrefs();
  const setPref = (patch: Partial<TrainingPreferences>) =>
    prefsUpdate.mutate(patch, { onError: (e) => toast.error(e) });
  return { p, update, save, setPref };
}

/** Profile → Workout: rest time, what the workout screen shows, targets. */
export function WorkoutSettings() {
  const { p, save, setPref } = useTrainingPrefs();
  if (!p) return null;
  const prefs = p.trainingPrefs;
  const range = prefs.defaultRepRange;

  return (
    <>
      <Card padded={false}>
        <View style={styles.rest}>
          <View style={styles.flex}>
            <Text>Default rest time</Text>
            <Text variant="bodySmall" tone="secondary">
              When an exercise has none of its own
            </Text>
          </View>
          <Stepper
            label="Default rest time"
            value={p.defaultRestSeconds}
            step={15}
            min={15}
            max={600}
            format={formatDuration}
            onChange={(v) => save({ defaultRestSeconds: v })}
            testID="default-rest"
          />
        </View>
        <SwitchRow
          title="Start rest timer automatically"
          subtitle="After each completed set"
          value={prefs.autoStartRestTimer}
          onChange={(v) => setPref({ autoStartRestTimer: v })}
        />
        <SwitchRow
          title="Keep screen on"
          value={prefs.keepScreenAwake}
          onChange={(v) => setPref({ keepScreenAwake: v })}
        />
        <ListRow
          title="Finish idle workouts"
          subtitle="Ends at your last activity, so idle time isn't counted"
          value={idleLabel(prefs.autoFinishIdleMinutes)}
          onPress={() =>
            dialogs.actions({
              title: 'Finish a workout after no activity for',
              message:
                'A forgotten workout is saved as it was at your last set or change. Paused workouts are never finished.',
              actions: IDLE_FINISH_CHOICES.map((m) => ({
                label: m === null ? 'Never (off)' : idleLabel(m),
                icon:
                  m === prefs.autoFinishIdleMinutes
                    ? ('checkmark' as const)
                    : ('ellipse-outline' as const),
                onPress: () => setPref({ autoFinishIdleMinutes: m }),
              })),
            })
          }
          divider={false}
          testID="idle-finish"
        />
      </Card>

      <SectionHeader title="Columns" />
      <Card padded={false}>
        <SwitchRow
          title="RIR (reps in reserve)"
          value={prefs.showRir}
          onChange={(v) => setPref({ showRir: v })}
          testID="show-rir"
        />
        <SwitchRow
          title="RPE (effort 1–10)"
          value={prefs.showRpe}
          onChange={(v) => setPref({ showRpe: v })}
          divider={false}
        />
      </Card>

      <SectionHeader title="Suggestions" />
      <Card padded={false}>
        <SwitchRow
          title="Progression suggestions"
          subtitle="Next weight or reps, from your logged sets"
          value={p.suggestionsEnabled}
          onChange={(v) => save({ suggestionsEnabled: v })}
          testID="suggestions-switch"
        />
        <View style={[styles.rest, styles.top]}>
          <View style={styles.flex}>
            <Text>Fewest reps</Text>
            <Text variant="bodySmall" tone="secondary">
              Target range for new exercises
            </Text>
          </View>
          <Stepper
            label="Lowest reps"
            value={range.min}
            step={1}
            min={1}
            max={range.max}
            onChange={(v) => setPref({ defaultRepRange: { min: v, max: range.max } })}
            testID="rep-range-min"
          />
        </View>
        <View style={[styles.rest, styles.top]}>
          <Text style={styles.flex}>Most reps</Text>
          <Stepper
            label="Highest reps"
            value={range.max}
            step={1}
            min={range.min}
            max={30}
            onChange={(v) => setPref({ defaultRepRange: { min: range.min, max: v } })}
            testID="rep-range-max"
          />
        </View>
        <View style={[styles.rest, styles.top]}>
          <View style={styles.flex}>
            <Text>Target reps in reserve</Text>
            <Text variant="bodySmall" tone="secondary">
              How hard suggestions push you
            </Text>
          </View>
          <Stepper
            label="Target reps in reserve"
            value={prefs.targetRir}
            step={1}
            min={0}
            max={5}
            onChange={(v) => setPref({ targetRir: v })}
            testID="target-rir"
          />
        </View>
      </Card>
    </>
  );
}

/** Profile → Alerts: how the end of a rest is signalled. */
export function RestAlertSettings() {
  const { p, setPref } = useTrainingPrefs();
  if (!p) return null;
  return (
    <Card padded={false}>
      <SwitchRow
        title="Rest timer sound"
        value={p.trainingPrefs.restTimerSound}
        onChange={(v) => setPref({ restTimerSound: v })}
      />
      <SwitchRow
        title="Vibration"
        subtitle="When a rest ends and when you complete a set"
        value={p.trainingPrefs.restTimerHaptics}
        onChange={(v) => setPref({ restTimerHaptics: v })}
        divider={false}
      />
    </Card>
  );
}

/** Profile → Units & formulas: 1RM formula and week start (both rebuild records). */
export function FormulaSettings() {
  const { p, update } = useTrainingPrefs();
  const repos = useRepositories();
  if (!p) return null;
  const rebuild = {
    onSuccess: () => repos.records.rebuildAll().catch(toast.error),
    onError: (e: unknown) => toast.error(e),
  };
  return (
    <Card padded={false}>
      <View style={[styles.block, styles.first]}>
        <Text>Estimated 1RM formula</Text>
        <Text variant="bodySmall" tone="secondary">
          {E1RM_FORMULA_LABELS[p.e1rmFormula].formula}
        </Text>
        <SegmentedControl
          accessibilityLabel="Estimated 1RM formula"
          segments={[
            { value: 'epley', label: 'Epley' },
            { value: 'brzycki', label: 'Brzycki' },
          ]}
          value={p.e1rmFormula}
          onChange={(f) => update.mutate({ e1rmFormula: f }, rebuild)}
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
          // Weekly streak badges depend on the week boundary.
          onChange={(v) => update.mutate({ weekStartsOn: Number(v) as 0 | 1 | 6 }, rebuild)}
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
  top: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  first: { borderTopWidth: 0 },
});
