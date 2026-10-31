import { formatDistanceToNowStrict } from 'date-fns';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { useRepositories } from '@/data/RepositoryProvider';
import type { ProgramView, TemplateSummary } from '@/data/repositories/routineRepository';
import { startWorkout } from '@/features/workout/startWorkout';
import { Button, IconButton, Text, colors, dialogs, radius, spacing, toast } from '@/ui';

export const RoutineCard = memo(function RoutineCard({
  routine,
  programs,
}: {
  routine: TemplateSummary;
  programs: ProgramView[];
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

  return (
    <Pressable
      role="button"
      aria-label={`Edit ${routine.name}`}
      onPress={() => router.push(`/routines/${routine.id}`)}
      style={({ pressed }) => [styles.card, pressed && styles.pressed]}
      testID={`routine-${routine.name}`}
    >
      <View style={styles.top}>
        <View style={styles.texts}>
          <Text variant="title" numberOfLines={1}>
            {routine.name}
          </Text>
          <Text variant="caption" tone="tertiary">
            {[
              routine.dayLabel,
              `${routine.exerciseCount} exercise${routine.exerciseCount === 1 ? '' : 's'}`,
              routine.lastPerformedAt
                ? `last done ${formatDistanceToNowStrict(routine.lastPerformedAt, { addSuffix: true })}`
                : 'not done yet',
            ]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        </View>
        <IconButton
          icon="ellipsis-horizontal"
          accessibilityLabel={`${routine.name} options`}
          onPress={menu}
        />
      </View>
      {routine.exerciseNames.length ? (
        <Text variant="bodySmall" tone="secondary" numberOfLines={2}>
          {routine.exerciseNames.join(', ')}
        </Text>
      ) : null}
      <Button
        label="Start workout"
        onPress={() => startWorkout(repos, { templateId: routine.id })}
        testID={`start-${routine.name}`}
      />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.lg,
    gap: spacing.sm,
  },
  pressed: { opacity: 0.85 },
  top: { flexDirection: 'row', alignItems: 'flex-start', gap: spacing.sm },
  texts: { flex: 1, gap: spacing.xxs },
});
