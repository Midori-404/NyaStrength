import Ionicons from '@expo/vector-icons/Ionicons';
import { formatDistanceToNowStrict } from 'date-fns';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useRepositories } from '@/data/RepositoryProvider';
import type { ProgramView, TemplateSummary } from '@/data/repositories/routineRepository';
import { startWorkout } from '@/features/workout/startWorkout';
import { IconButton, Tag, Text, colors, dialogs, fonts, spacing, toast } from '@/ui';

/** One routine as a compact row: tap to edit, ▶ to start, ⋯ (or long-press) for more. */
export const RoutineCard = memo(function RoutineCard({
  routine,
  programs,
  isNext = false,
  last = false,
}: {
  routine: TemplateSummary;
  programs: ProgramView[];
  /** The routine due next (see nextRoutine). */
  isNext?: boolean;
  /** No divider below the last row of a list. */
  last?: boolean;
}) {
  const repos = useRepositories();

  const moveTo = () =>
    dialogs.actions({
      title: 'Move to program',
      actions: [
        ...programs
          .filter((p) => p.id !== routine.programId)
          .map((p) => ({
            label: p.name,
            icon: 'folder-outline' as const,
            onPress: () => repos.routines.moveTemplate(routine.id, p.id).catch(toast.error),
          })),
        ...(routine.programId
          ? [
              {
                label: 'No program',
                icon: 'remove-circle-outline' as const,
                onPress: () => repos.routines.moveTemplate(routine.id, null).catch(toast.error),
              },
            ]
          : []),
      ],
    });

  const menu = () =>
    dialogs.actions({
      title: routine.name,
      actions: [
        {
          label: 'Edit routine',
          icon: 'create-outline',
          onPress: () => router.push(`/routines/${routine.id}`),
        },
        {
          label: 'Duplicate',
          icon: 'copy-outline',
          onPress: () =>
            repos.routines
              .duplicateTemplate(routine.id)
              .then(() => toast.show('Routine duplicated', { tone: 'success' }))
              .catch(toast.error),
        },
        { label: 'Move to program…', icon: 'folder-open-outline', onPress: moveTo },
        {
          label: 'Delete routine',
          icon: 'trash-outline',
          destructive: true,
          onPress: async () => {
            const ok = await dialogs.confirm({
              title: `Delete ${routine.name}?`,
              message: 'Workouts you already logged with it are kept.',
              confirmLabel: 'Delete routine',
              destructive: true,
            });
            if (ok) repos.routines.deleteTemplate(routine.id).catch(toast.error);
          },
        },
      ],
    });

  const meta = [
    routine.dayLabel,
    `${routine.exerciseCount} exercise${routine.exerciseCount === 1 ? '' : 's'}`,
    routine.lastPerformedAt
      ? formatDistanceToNowStrict(routine.lastPerformedAt, { addSuffix: true })
      : 'not done yet',
  ]
    .filter(Boolean)
    .join(' · ');

  return (
    <Pressable
      role="button"
      aria-label={`Edit ${routine.name}`}
      onPress={() => router.push(`/routines/${routine.id}`)}
      onLongPress={menu}
      style={({ pressed }) => [styles.row, !last && styles.divider, pressed && styles.pressed]}
      testID={`routine-${routine.name}`}
    >
      <View style={styles.texts}>
        <View style={styles.titleLine}>
          <Text variant="body" numberOfLines={1} style={styles.name}>
            {routine.name}
          </Text>
          {isNext ? <Tag label="Next" tone="accent" /> : null}
        </View>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {meta}
        </Text>
      </View>
      <IconButton
        icon="ellipsis-horizontal"
        accessibilityLabel={`${routine.name} options`}
        onPress={menu}
      />
      <Pressable
        role="button"
        aria-label={`Start ${routine.name}`}
        onPress={() => startWorkout(repos, { templateId: routine.id })}
        hitSlop={6}
        style={({ pressed }) => [styles.play, pressed && styles.pressed]}
        testID={`start-${routine.name}`}
      >
        <Ionicons name="play" size={16} color={colors.onAccent} />
      </Pressable>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: 64,
    paddingVertical: spacing.sm,
    paddingLeft: spacing.lg,
    paddingRight: spacing.md,
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  pressed: { opacity: 0.7 },
  texts: { flex: 1, gap: 2 },
  titleLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flexShrink: 1, fontFamily: fonts.medium },
  play: {
    width: 40,
    height: 40,
    borderRadius: 20,
    backgroundColor: colors.accent,
    alignItems: 'center',
    justifyContent: 'center',
  },
});
