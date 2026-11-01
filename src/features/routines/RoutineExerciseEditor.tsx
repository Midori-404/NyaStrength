import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { SET_TYPES } from '@/core/domain/enums';
import { fromKg, toKg, type WeightUnit } from '@/core/units/units';
import { SET_TYPE_LABELS, formatDuration } from '@/features/workout/format';
import {
  Button,
  IconButton,
  NumberInput,
  Tag,
  Text,
  TextField,
  colors,
  dialogs,
  radius,
  spacing,
} from '@/ui';
import { useRoutineDraft, type DraftExercise } from './draftStore';

const REST_OPTIONS = [null, 30, 45, 60, 90, 120, 150, 180, 240, 300];

export const RoutineExerciseEditor = memo(function RoutineExerciseEditor({
  exercise,
  index,
  count,
  unit,
  supersetLabel,
  defaultRestSeconds,
}: {
  exercise: DraftExercise;
  index: number;
  count: number;
  unit: WeightUnit;
  supersetLabel: string | null;
  defaultRestSeconds: number;
}) {
  const store = useRoutineDraft.getState;
  const isDuration = exercise.loadType === 'duration';
  const hasLoad = exercise.loadType !== 'bodyweight_reps' && !isDuration;

  const menu = () =>
    dialogs.actions({
      title: exercise.name,
      actions: [
        ...(index > 0
          ? [
              {
                label: 'Move up',
                icon: 'arrow-up' as const,
                onPress: () => store().moveExercise(exercise.key, -1),
              },
            ]
          : []),
        ...(index < count - 1
          ? [
              {
                label: 'Move down',
                icon: 'arrow-down' as const,
                onPress: () => store().moveExercise(exercise.key, 1),
              },
              {
                label: 'Superset with next exercise',
                icon: 'link-outline' as const,
                onPress: () => store().linkWithNext(exercise.key),
              },
            ]
          : []),
        ...(exercise.supersetGroupId
          ? [
              {
                label: 'Remove from superset',
                icon: 'unlink-outline' as const,
                onPress: () => store().unlink(exercise.key),
              },
            ]
          : []),
        {
          label: 'Remove exercise',
          icon: 'trash-outline' as const,
          destructive: true,
          onPress: () => store().removeExercise(exercise.key),
        },
      ],
    });

  const chooseRest = () =>
    dialogs.actions({
      title: 'Rest after each set',
      actions: REST_OPTIONS.map((r) => ({
        label: r === null ? `Default (${formatDuration(defaultRestSeconds)})` : formatDuration(r),
        onPress: () => store().updateExercise(exercise.key, { restSeconds: r }),
      })),
    });

  return (
    <View
      style={[styles.card, supersetLabel ? styles.superset : null]}
      testID={`routine-exercise-${exercise.name}`}
    >
      <View style={styles.header}>
        <View style={styles.flex}>
          {supersetLabel ? <Tag label={supersetLabel} tone="accent" /> : null}
          <Text variant="title" numberOfLines={2}>
            {exercise.name}
          </Text>
        </View>
        <IconButton
          icon="ellipsis-horizontal"
          accessibilityLabel={`${exercise.name} options`}
          onPress={menu}
        />
      </View>

      <Pressable
        role="button"
        onPress={chooseRest}
        style={styles.rest}
        aria-label="Change rest time"
      >
        <Text variant="bodySmall" tone="secondary">
          Rest: {formatDuration(exercise.restSeconds ?? defaultRestSeconds)}
          {exercise.restSeconds === null ? ' (default)' : ''}
        </Text>
      </Pressable>

      <View style={styles.tableHeader}>
        <Text variant="caption" tone="tertiary" style={styles.colSet}>
          SET
        </Text>
        {isDuration ? (
          <Text variant="caption" tone="tertiary" style={styles.colReps}>
            SECONDS
          </Text>
        ) : (
          <Text variant="caption" tone="tertiary" style={styles.colReps}>
            REPS (MIN–MAX)
          </Text>
        )}
        {hasLoad ? (
          <Text variant="caption" tone="tertiary" align="center" style={styles.colLoad}>
            {unit.toUpperCase()}
          </Text>
        ) : null}
        <Text variant="caption" tone="tertiary" align="center" style={styles.colRir}>
          RIR
        </Text>
        <View style={styles.colIcon} />
      </View>

      {exercise.sets.map((set, i) => (
        <View key={set.key} style={styles.setRow}>
          <Pressable
            role="button"
            aria-label={`Set ${i + 1}: ${SET_TYPE_LABELS[set.setType]}. Change type`}
            style={styles.colSet}
            onPress={() =>
              dialogs.actions({
                title: `Set ${i + 1} type`,
                actions: SET_TYPES.map((t) => ({
                  label: SET_TYPE_LABELS[t],
                  onPress: () => store().updateSet(exercise.key, set.key, { setType: t }),
                })),
              })
            }
          >
            <Text variant="label" tone={set.setType === 'working' ? 'primary' : 'accent'} numeric>
              {set.setType === 'warmup'
                ? 'W'
                : set.setType === 'dropset'
                  ? 'D'
                  : set.setType === 'failure'
                    ? 'F'
                    : i + 1}
            </Text>
          </Pressable>
          {isDuration ? (
            <View style={[styles.colReps, styles.range]}>
              <NumberInput
                label={`Set ${i + 1} target seconds`}
                value={set.targetDurationSeconds}
                onChange={(v) =>
                  store().updateSet(exercise.key, set.key, { targetDurationSeconds: v })
                }
                max={86400}
                width="fill"
              />
            </View>
          ) : (
            <View style={[styles.colReps, styles.range]}>
              <NumberInput
                label={`Set ${i + 1} minimum reps`}
                value={set.targetRepsMin}
                onChange={(v) => store().updateSet(exercise.key, set.key, { targetRepsMin: v })}
                max={1000}
                width="fill"
              />
              <Text tone="tertiary">–</Text>
              <NumberInput
                label={`Set ${i + 1} maximum reps`}
                value={set.targetRepsMax}
                onChange={(v) => store().updateSet(exercise.key, set.key, { targetRepsMax: v })}
                max={1000}
                width="fill"
              />
            </View>
          )}
          {hasLoad ? (
            <View style={[styles.colLoad, styles.range]}>
              <NumberInput
                label={`Set ${i + 1} target weight in ${unit}`}
                value={set.targetWeightKg === null ? null : fromKg(set.targetWeightKg, unit)}
                onChange={(v) =>
                  store().updateSet(exercise.key, set.key, {
                    targetWeightKg: v === null ? null : toKg(v, unit),
                  })
                }
                decimals={2}
                max={unit === 'kg' ? 2000 : 4409}
                width="fill"
                placeholder="–"
              />
            </View>
          ) : null}
          <View style={[styles.colRir, styles.range]}>
            <NumberInput
              label={`Set ${i + 1} target reps in reserve`}
              value={set.targetRir}
              onChange={(v) => store().updateSet(exercise.key, set.key, { targetRir: v })}
              max={10}
              width="fill"
              placeholder="–"
            />
          </View>
          <View style={styles.colIcon}>
            <IconButton
              icon="close"
              size={18}
              accessibilityLabel={`Remove set ${i + 1}`}
              onPress={() => store().removeSet(exercise.key, set.key)}
              disabled={exercise.sets.length <= 1}
            />
          </View>
        </View>
      ))}

      <Button label="Add set" variant="ghost" onPress={() => store().addSet(exercise.key)} />

      <TextField
        value={exercise.instructions ?? ''}
        onChangeText={(v) => store().updateExercise(exercise.key, { instructions: v || null })}
        placeholder="Notes / cues for this exercise (optional)"
        multiline
        maxLength={1000}
      />
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.sm,
  },
  superset: { borderLeftWidth: 3, borderLeftColor: colors.accent },
  header: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  flex: { flex: 1, gap: spacing.xs },
  rest: { alignSelf: 'flex-start', paddingVertical: spacing.xs },
  // Header and rows share the same column sizes, so everything lines up on any screen width:
  // fixed set-number and remove columns, the rest shared proportionally.
  tableHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  setRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  colSet: { width: 24, alignItems: 'center' },
  colReps: { flex: 2.2, minWidth: 0 },
  colLoad: { flex: 1.4, minWidth: 0 },
  colRir: { flex: 0.9, minWidth: 0 },
  colIcon: { width: 36, alignItems: 'center' },
  range: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
});
