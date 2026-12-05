import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { SPLIT_TYPE_LABELS } from '@/core/domain/enums';
import { useRepositories } from '@/data/RepositoryProvider';
import { usePrograms, useTemplates } from '@/data/queries/routines';
import { useActiveSession } from '@/data/queries/sessions';
import { createProgramFlow, programMenu } from '@/features/routines/programDialogs';
import { nextRoutine } from '@/features/routines/nextRoutine';
import { RoutineCard } from '@/features/routines/RoutineCard';
import { ActiveWorkoutCard } from '@/features/workout/ActiveWorkoutCard';
import { startWorkout } from '@/features/workout/startWorkout';
import {
  Button,
  Card,
  EmptyState,
  IconButton,
  Screen,
  SectionHeader,
  Text,
  dialogs,
  spacing,
} from '@/ui';

export default function WorkoutScreen() {
  const repos = useRepositories();
  const active = useActiveSession();
  const programs = usePrograms();
  const templates = useTemplates();
  const programList = programs.data ?? [];
  const routineList = templates.data ?? [];
  const next = nextRoutine(routineList);
  const ungrouped = routineList.filter(
    (r) => !r.programId || !programList.some((p) => p.id === r.programId),
  );

  const newMenu = () =>
    dialogs.actions({
      title: 'Create',
      actions: [
        { label: 'New routine', icon: 'list-outline', onPress: () => router.push('/routines/new') },
        {
          label: 'New program (split)',
          icon: 'folder-outline',
          onPress: () => createProgramFlow(repos),
        },
      ],
    });

  return (
    <Screen
      title="Workout"
      testID="workout-screen"
      headerRight={
        <View style={styles.headerActions}>
          <IconButton
            icon="calculator-outline"
            accessibilityLabel="Plate calculator"
            onPress={() => router.push('/tools/plates')}
          />
          <IconButton
            icon="library-outline"
            accessibilityLabel="Exercise library"
            onPress={() => router.push('/exercises')}
          />
        </View>
      }
    >
      {active.data ? (
        <ActiveWorkoutCard session={active.data} />
      ) : (
        <Button
          label="Start empty workout"
          variant="secondary"
          size="lg"
          onPress={() => startWorkout(repos)}
          fullWidth
          testID="start-empty"
        />
      )}

      <SectionHeader
        title="Routines"
        right={<Button label="New" variant="ghost" onPress={newMenu} testID="new-routine-menu" />}
      />

      {templates.isSuccess && routineList.length === 0 && programList.length === 0 ? (
        <EmptyState
          icon="list-outline"
          title="No routines yet"
          message="Build a routine once and start it in one tap. Group routines into a program like Push/Pull/Legs."
          action={<Button label="Create routine" onPress={() => router.push('/routines/new')} />}
        />
      ) : null}

      {programList.map((p) => {
        const items = routineList.filter((r) => r.programId === p.id);
        return (
          <View key={p.id} style={styles.group}>
            <View style={styles.programHeader}>
              <View style={styles.flex}>
                <Text variant="title">{p.name}</Text>
                <Text variant="caption" tone="tertiary">
                  {SPLIT_TYPE_LABELS[p.splitType]} · {items.length} routine
                  {items.length === 1 ? '' : 's'}
                </Text>
              </View>
              <IconButton
                icon="add"
                accessibilityLabel={`Add routine to ${p.name}`}
                onPress={() =>
                  router.push({
                    pathname: '/routines/[id]',
                    params: { id: 'new', programId: p.id },
                  })
                }
              />
              <IconButton
                icon="ellipsis-horizontal"
                accessibilityLabel={`${p.name} options`}
                onPress={() => programMenu(repos, p)}
              />
            </View>
            {items.length === 0 ? (
              <Text variant="bodySmall" tone="tertiary">
                No routines in this program yet.
              </Text>
            ) : (
              <Card padded={false}>
                {items.map((r, i) => (
                  <RoutineCard
                    key={r.id}
                    routine={r}
                    programs={programList}
                    isNext={!active.data && r.id === next?.id}
                    last={i === items.length - 1}
                  />
                ))}
              </Card>
            )}
          </View>
        );
      })}

      {ungrouped.length > 0 ? (
        <View style={styles.group}>
          {programList.length > 0 ? <Text variant="title">Other routines</Text> : null}
          <Card padded={false}>
            {ungrouped.map((r, i) => (
              <RoutineCard
                key={r.id}
                routine={r}
                programs={programList}
                isNext={!active.data && r.id === next?.id}
                last={i === ungrouped.length - 1}
              />
            ))}
          </Card>
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row' },
  group: { gap: spacing.sm },
  programHeader: { flexDirection: 'row', alignItems: 'center', gap: spacing.xs },
  flex: { flex: 1 },
});
