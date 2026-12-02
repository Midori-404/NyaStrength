import { router, useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { View } from 'react-native';

import { NOTE_CATEGORIES } from '@/core/domain/enums';
import { NOTE_CATEGORY_LABELS } from '@/core/domain/workout';
import { useRepositories } from '@/data/RepositoryProvider';
import { useProfile } from '@/data/queries/profile';
import { useSessionSummary } from '@/data/queries/sessions';
import { parseMinutes } from '@/features/history/parseDateTime';
import { WorkoutView, type WorkoutEditHandlers } from '@/features/history/WorkoutView';
import { Button, EmptyState, ErrorState, IconButton, Screen, dialogs, toast } from '@/ui';

export default function HistoryDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const repos = useRepositories();
  const summary = useSessionSummary(id);
  const weekStartsOn = useProfile().data?.weekStartsOn ?? 1;
  const [editing, setEditing] = useState(false);
  const s = summary.data;

  const edit: WorkoutEditHandlers = useMemo(
    () => ({
      updateSet: (setId, patch) => repos.history.updateSet(setId, patch).catch(toast.error),
      deleteSet: async (setId) => {
        const ok = await dialogs.confirm({
          title: 'Delete this set?',
          confirmLabel: 'Delete set',
          destructive: true,
        });
        if (ok) repos.history.deleteSet(setId).catch(toast.error);
      },
      addSet: (sessionExerciseId) => {
        const ex = s?.exercises.find((e) => e.id === sessionExerciseId);
        const last = ex?.sets[ex.sets.length - 1];
        const values = last
          ? { weightKg: last.weightKg, reps: last.reps, durationSeconds: last.durationSeconds }
          : ex?.loadType === 'duration'
            ? { durationSeconds: 30 }
            : {
                weightKg:
                  ex?.loadType === 'weight_reps' || ex?.loadType === 'assisted_bodyweight'
                    ? 0
                    : null,
                reps: 1,
              };
        repos.history.addSet(sessionExerciseId, values).catch(toast.error);
      },
      deleteExercise: async (sessionExerciseId, name) => {
        const ok = await dialogs.confirm({
          title: `Remove ${name}?`,
          message: 'Its sets in this workout are deleted. Records are recalculated.',
          confirmLabel: 'Remove exercise',
          destructive: true,
        });
        if (ok) repos.history.deleteExercise(sessionExerciseId).catch(toast.error);
      },
      addExercises: () =>
        router.push({ pathname: '/exercises/pick', params: { target: 'history', sessionId: id } }),
    }),
    [repos, s, id],
  );

  if (summary.isError)
    return (
      <Screen title="" back>
        <ErrorState
          title="Couldn't load this workout"
          error={summary.error}
          onRetry={() => void summary.refetch()}
        />
      </Screen>
    );
  if (summary.isLoading)
    return (
      <Screen title="" back>
        {null}
      </Screen>
    );
  if (!s || s.status !== 'completed') {
    return (
      <Screen title="Workout" back>
        <EmptyState
          icon="alert-circle-outline"
          title="Workout not found"
          message="It may have been deleted."
        />
      </Screen>
    );
  }

  const rename = async () => {
    const name = await dialogs.prompt({
      title: 'Workout name',
      initialValue: s.name,
      validate: (v) => (v.trim() ? null : 'Enter a name'),
    });
    if (name !== null) repos.sessions.rename(s.id, name).catch(toast.error);
  };

  const changeTime = async () => {
    const start = await dialogs.dateTime({
      title: 'When did this workout start?',
      initial: s.startedAt,
      max: Date.now(),
      weekStartsOn,
      confirmLabel: 'Next',
    });
    if (start === null) return;
    const minutes = await dialogs.prompt({
      title: 'Duration (minutes)',
      initialValue: String(
        Math.max(1, Math.round(((s.endedAt ?? s.startedAt) - s.startedAt) / 60000)),
      ),
      keyboardType: 'number-pad',
      validate: (v) => (parseMinutes(v) === null ? 'Enter 1–1440 minutes' : null),
    });
    if (minutes === null) return;
    repos.history
      .updateTimes(s.id, start, start + parseMinutes(minutes)! * 60_000)
      .catch(toast.error);
  };

  const addNote = () =>
    dialogs.actions({
      title: 'Note about…',
      actions: NOTE_CATEGORIES.map((category) => ({
        label: NOTE_CATEGORY_LABELS[category],
        onPress: async () => {
          const body = await dialogs.prompt({
            title: NOTE_CATEGORY_LABELS[category],
            multiline: true,
            validate: (v) => (v.trim() ? null : 'Note is empty'),
          });
          if (body !== null)
            repos.sessions.addNote(s.id, null, { category, body }).catch(toast.error);
        },
      })),
    });

  const remove = async () => {
    const ok = await dialogs.confirm({
      title: `Delete ${s.name}?`,
      message: 'The workout is removed from your history and records are recalculated.',
      confirmLabel: 'Delete workout',
      destructive: true,
    });
    if (!ok) return;
    try {
      await repos.history.deleteWorkout(s.id);
      toast.show('Workout deleted');
      router.back();
    } catch (error) {
      toast.error(error);
    }
  };

  const menu = () =>
    dialogs.actions({
      title: s.name,
      actions: [
        { label: 'Rename', icon: 'create-outline', onPress: () => void rename() },
        {
          label: s.unit === 'kg' ? 'Show weights in pounds' : 'Show weights in kilograms',
          icon: 'swap-horizontal',
          onPress: () =>
            void repos.sessions.setUnit(s.id, s.unit === 'kg' ? 'lb' : 'kg').catch(toast.error),
        },
        {
          label: 'Change date and time',
          icon: 'calendar-outline',
          onPress: () => void changeTime(),
        },
        { label: 'Add note', icon: 'document-text-outline', onPress: addNote },
        {
          label: 'Delete workout',
          icon: 'trash-outline',
          destructive: true,
          onPress: () => void remove(),
        },
      ],
    });

  return (
    <Screen
      title={s.name}
      back
      testID="history-detail"
      headerRight={
        <View style={{ flexDirection: 'row' }}>
          <Button
            label={editing ? 'Done' : 'Edit'}
            variant={editing ? 'primary' : 'ghost'}
            onPress={() => setEditing((v) => !v)}
            testID="history-edit-toggle"
          />
          <IconButton
            icon="ellipsis-horizontal"
            accessibilityLabel="Workout options"
            onPress={menu}
          />
        </View>
      }
    >
      <WorkoutView summary={s} unit={s.unit} editing={editing} edit={edit} />
    </Screen>
  );
}
