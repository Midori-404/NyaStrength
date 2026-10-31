import { router, useLocalSearchParams } from 'expo-router';
import { useCallback, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { useProfile } from '@/data/queries/profile';
import { useRepositories } from '@/data/RepositoryProvider';
import type { ExerciseListItem } from '@/data/repositories/exerciseRepository';
import { ExerciseBrowser } from '@/features/exercises/ExerciseBrowser';
import { useExerciseChoice } from '@/features/exercises/choiceStore';
import { useRoutineDraft } from '@/features/routines/draftStore';
import { Button, IconButton, Screen, colors, spacing, toast } from '@/ui';

/**
 * Multi-select exercise picker. target=session adds to the open workout (saved immediately);
 * target=routine adds to the routine being edited; target=history adds to a finished workout;
 * target=filter chooses ONE exercise (History filter, Progress selector).
 */
export default function PickExercisesScreen() {
  const { target, sessionId } = useLocalSearchParams<{
    target: 'session' | 'routine' | 'history' | 'filter';
    sessionId?: string;
  }>();
  const single = target === 'filter';
  const repos = useRepositories();
  const profile = useProfile();
  const [selected, setSelected] = useState<ExerciseListItem[]>([]);
  const [busy, setBusy] = useState(false);

  const toggle = useCallback(
    (e: ExerciseListItem) => {
      if (single) {
        // Choosing one exercise (filters): pick it and go back immediately.
        useExerciseChoice.getState().choose({ id: e.id, name: e.name });
        router.back();
        return;
      }
      setSelected((cur) =>
        cur.some((x) => x.id === e.id) ? cur.filter((x) => x.id !== e.id) : [...cur, e],
      );
    },
    [single],
  );

  const confirm = async () => {
    if (selected.length === 0 || busy) return;
    setBusy(true);
    try {
      if (target === 'session' && sessionId) {
        await repos.sessions.addExercises(
          sessionId,
          selected.map((e) => e.id),
        );
      } else if (target === 'history' && sessionId) {
        await repos.history.addExercises(
          sessionId,
          selected.map((e) => e.id),
        );
      } else {
        const range = profile.data?.trainingPrefs.defaultRepRange ?? { min: 8, max: 12 };
        useRoutineDraft
          .getState()
          .addExercises(selected, { repsMin: range.min, repsMax: range.max, sets: 3 });
      }
      router.back();
    } catch (error) {
      toast.error(error);
      setBusy(false);
    }
  };

  return (
    <Screen
      title={single ? 'Choose an exercise' : 'Add exercises'}
      back
      scroll={false}
      edges={['top', 'bottom']}
      headerRight={
        <IconButton
          icon="add"
          accessibilityLabel="Create custom exercise"
          onPress={() => router.push('/exercises/new')}
        />
      }
      footer={
        single ? undefined : (
          <View style={styles.footer}>
            <Button
              label={
                selected.length
                  ? `Add ${selected.length} exercise${selected.length === 1 ? '' : 's'}`
                  : 'Select exercises'
              }
              onPress={confirm}
              disabled={selected.length === 0}
              loading={busy}
              fullWidth
              size="lg"
              testID="pick-confirm"
            />
          </View>
        )
      }
    >
      <ExerciseBrowser mode="pick" selected={selected.map((s) => s.id)} onPress={toggle} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  footer: {
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
});
