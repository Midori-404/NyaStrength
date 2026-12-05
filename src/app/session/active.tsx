import Ionicons from '@expo/vector-icons/Ionicons';
import { activateKeepAwakeAsync, deactivateKeepAwake } from 'expo-keep-awake';
import { router } from 'expo-router';
import { useEffect, useMemo } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';

import { formatOptions, suggestNext, type Suggestion } from '@/core/overload/overload';
import { NOTE_CATEGORY_LABELS } from '@/core/domain/workout';
import { BLOCK_KIND_LABELS, blockKind, supersetLabels } from '@/core/session/session';
import { exerciseTotals, sumTotals } from '@/core/volume/volume';
import { formatVolume } from '@/core/units/units';
import { useRepositories } from '@/data/RepositoryProvider';
import { useProfile } from '@/data/queries/profile';
import { useActiveSession } from '@/data/queries/sessions';
import { useServices } from '@/features/boot/ServicesProvider';
import { ExerciseCard } from '@/features/workout/ExerciseCard';
import { Keypad } from '@/features/workout/Keypad';
import { conversionHint } from '@/features/workout/keypad';
import { RestTimerBar } from '@/features/workout/RestTimerBar';
import { startWorkout } from '@/features/workout/startWorkout';
import { WorkoutClock } from '@/features/workout/WorkoutClock';
import { useWorkoutController } from '@/features/workout/useWorkoutController';
import { useWorkoutUi } from '@/features/workout/uiStore';
import type { SessionExerciseView } from '@/data/repositories/sessionRepository';
import {
  Button,
  EmptyState,
  IconButton,
  Text,
  colors,
  dialogs,
  radius,
  spacing,
  toast,
} from '@/ui';

const KEEP_AWAKE_TAG = 'active-workout';

const FIELD_TITLES = {
  weight: 'Weight',
  reps: 'Reps',
  rir: 'Reps in reserve (0–10)',
  rpe: 'RPE (1–10)',
  duration: 'Seconds',
} as const;

export default function ActiveWorkoutScreen() {
  const repos = useRepositories();
  const { restTimer } = useServices();
  const sessionQuery = useActiveSession();
  const profile = useProfile();
  const session = sessionQuery.data ?? null;
  const c = useWorkoutController(session, profile.data);
  const editing = useWorkoutUi((s) => s.editing);
  const upNextSetId = useWorkoutUi((s) => s.upNextSetId);
  const prefs = profile.data?.trainingPrefs;

  // Keep the screen on during the workout (user preference).
  useEffect(() => {
    if (!prefs?.keepScreenAwake) return;
    activateKeepAwakeAsync(KEEP_AWAKE_TAG).catch(() => undefined);
    return () => {
      deactivateKeepAwake(KEEP_AWAKE_TAG).catch(() => undefined);
    };
  }, [prefs?.keepScreenAwake]);

  const labels = useMemo(() => supersetLabels(session?.exercises ?? []), [session?.exercises]);
  const totals = useMemo(
    () =>
      sumTotals(
        (session?.exercises ?? []).map((e) =>
          exerciseTotals(e.sets, e.loadType, session?.bodyweightKg ?? null),
        ),
      ),
    [session],
  );

  // Progressive-overload suggestions from each exercise's recorded history.
  const suggestions = useMemo(() => {
    const map = new Map<string, Suggestion | null>();
    if (!session || !profile.data?.suggestionsEnabled) return map;
    for (const e of session.exercises) {
      const target = e.sets.find(
        (x) => x.setType !== 'warmup' && (x.targetRepsMin !== null || x.targetRepsMax !== null),
      );
      const range = profile.data.trainingPrefs.defaultRepRange;
      map.set(
        e.id,
        suggestNext({
          recent: e.recent,
          loadType: e.loadType,
          repsMin: target?.targetRepsMin ?? target?.targetRepsMax ?? range.min,
          repsMax: target?.targetRepsMax ?? target?.targetRepsMin ?? range.max,
          targetRir: profile.data.trainingPrefs.targetRir,
          step: c.specFor(e, 'weight').step,
          unit: c.unit,
        }),
      );
    }
    return map;
  }, [session, profile.data, c]);

  const showSuggestion = (exercise: SessionExerciseView, suggestion: Suggestion) =>
    dialogs.actions({
      title: formatOptions(suggestion, c.unit),
      message: `${suggestion.reason} Based on your logged sets. You can turn suggestions off in Profile.`,
      actions: suggestion.options.map((o) => ({
        label: `Fill empty sets with ${formatOptions({ ...suggestion, options: [o] }, c.unit)}`,
        icon: 'sparkles-outline' as const,
        onPress: () => void c.applySuggestion(exercise, o),
      })),
    });

  if (sessionQuery.isLoading) return <View style={styles.root} />;
  if (!session) {
    return (
      <SafeAreaView style={styles.root}>
        <View style={styles.headerRow}>
          <IconButton
            icon="chevron-down"
            accessibilityLabel="Close"
            onPress={() => router.back()}
          />
        </View>
        <EmptyState
          icon="barbell-outline"
          title="No workout in progress"
          action={<Button label="Start empty workout" onPress={() => startWorkout(repos)} />}
        />
      </SafeAreaView>
    );
  }

  const unit = c.unit;
  const editingExercise = editing
    ? session.exercises.find((e) => e.id === editing.sessionExerciseId)
    : undefined;
  const editingSpec = editing && editingExercise ? c.specFor(editingExercise, editing.field) : null;

  const finish = async () => {
    await c.commit();
    const completed = session.exercises.reduce(
      (n, e) => n + e.sets.filter((s) => s.isCompleted).length,
      0,
    );
    const unfinished = session.exercises.reduce(
      (n, e) => n + (e.skipped ? 0 : e.sets.filter((s) => !s.isCompleted).length),
      0,
    );
    if (completed === 0) {
      toast.show('Complete at least one set, or cancel the workout.', { tone: 'error' });
      return;
    }
    const ok = await dialogs.confirm({
      title: 'Finish workout?',
      message: unfinished
        ? `${unfinished} unfinished set${unfinished === 1 ? '' : 's'} will be discarded.`
        : 'Great work. Your workout will be saved.',
      confirmLabel: 'Finish workout',
    });
    if (!ok) return;
    try {
      useWorkoutUi.getState().setEditing(null);
      useWorkoutUi.getState().setUpNext(null);
      await repos.sessions.finish(session.id);
      await restTimer.getState().skip();
      router.replace({ pathname: '/session/[id]/summary', params: { id: session.id, fresh: '1' } });
    } catch (error) {
      toast.error(error);
    }
  };

  const cancel = async () => {
    const ok = await dialogs.confirm({
      title: 'Cancel workout?',
      message: 'Everything logged in this workout will be deleted.',
      confirmLabel: 'Cancel workout',
      destructive: true,
    });
    if (!ok) return;
    try {
      useWorkoutUi.getState().setEditing(null);
      await repos.sessions.cancel(session.id);
      await restTimer.getState().skip();
      router.back();
    } catch (error) {
      toast.error(error);
    }
  };

  const rename = async () => {
    const name = await dialogs.prompt({
      title: 'Workout name',
      initialValue: session.name,
      validate: (v) => (v.trim() ? null : 'Enter a name'),
    });
    if (name !== null) repos.sessions.rename(session.id, name).catch(toast.error);
  };

  const paused = session.status === 'paused';
  const togglePause = () =>
    (paused ? repos.sessions.resume(session.id) : repos.sessions.pause(session.id)).catch(
      toast.error,
    );

  /** Everything besides Finish lives here, so the screen stays about the sets. */
  const workoutMenu = () =>
    dialogs.actions({
      title: session.name,
      actions: [
        { label: 'Rename workout', icon: 'create-outline', onPress: () => void rename() },
        {
          label: paused ? 'Resume workout' : 'Pause workout',
          icon: paused ? 'play-outline' : 'pause-outline',
          onPress: () => void togglePause(),
        },
        {
          label: 'Add workout note',
          icon: 'document-text-outline',
          onPress: () => c.addNoteFlow(null),
        },
        {
          label: 'Cancel workout',
          icon: 'trash-outline',
          destructive: true,
          onPress: () => void cancel(),
        },
      ],
    });

  return (
    <SafeAreaView style={styles.root} edges={['top', 'bottom']} testID="active-workout">
      <View style={styles.headerRow}>
        <IconButton
          icon="chevron-down"
          accessibilityLabel="Minimise workout"
          onPress={() => router.back()}
        />
        <Pressable
          role="button"
          aria-label="Rename workout"
          onPress={() => void rename()}
          style={styles.titleArea}
        >
          <Text variant="title" numberOfLines={1}>
            {session.name}
          </Text>
          <WorkoutClock session={session} paused={paused} />
        </Pressable>
        <Pressable
          role="button"
          aria-label={`Weights in ${unit === 'kg' ? 'kilograms' : 'pounds'}. Switch this workout to ${unit === 'kg' ? 'pounds' : 'kilograms'}`}
          onPress={() => void c.setWorkoutUnit(unit === 'kg' ? 'lb' : 'kg')}
          hitSlop={6}
          style={({ pressed }) => [styles.unitButton, pressed && styles.unitButtonPressed]}
          testID="workout-unit"
        >
          <Text variant="label" numeric>
            {unit}
          </Text>
          <Ionicons name="swap-horizontal" size={14} color={colors.textSecondary} />
        </Pressable>
        <IconButton
          icon="ellipsis-horizontal"
          accessibilityLabel="Workout options"
          onPress={workoutMenu}
          testID="workout-menu"
        />
        <Button label="Finish" onPress={() => void finish()} testID="finish-workout" />
      </View>
      {paused ? (
        <Pressable
          role="button"
          aria-label="Workout paused. Resume"
          onPress={() => void togglePause()}
          style={styles.paused}
          testID="workout-paused"
        >
          <Ionicons name="pause" size={14} color={colors.warning} />
          <Text variant="label" style={styles.pausedText}>
            Paused · tap to resume
          </Text>
        </Pressable>
      ) : null}
      <View style={styles.stats}>
        <Text variant="caption" tone="secondary" numeric>
          {formatVolume(totals.volumeKg, unit)} {unit} · {totals.sets} set
          {totals.sets === 1 ? '' : 's'} · {totals.reps} rep{totals.reps === 1 ? '' : 's'}
        </Text>
      </View>

      <ScrollView
        style={styles.flex}
        contentContainerStyle={styles.list}
        keyboardShouldPersistTaps="handled"
        testID="workout-scroll"
      >
        {session.exercises.length === 0 ? (
          <EmptyState
            icon="add-circle-outline"
            title="Add your first exercise"
            message="Pick exercises from the library to start logging."
          />
        ) : null}
        {session.exercises.map((e) => {
          const label = labels.get(e.id);
          return (
            <ExerciseCard
              key={e.id}
              exercise={e}
              unit={unit}
              showRir={prefs?.showRir ?? false}
              showRpe={prefs?.showRpe ?? false}
              supersetLabel={
                label
                  ? `${BLOCK_KIND_LABELS[blockKind(label.size)]} ${label.letter}${label.index + 1}`
                  : null
              }
              defaultRestSeconds={profile.data?.defaultRestSeconds ?? 120}
              editingSetId={editing?.sessionExerciseId === e.id ? editing.setId : null}
              editingField={editing?.sessionExerciseId === e.id ? editing.field : null}
              editingBuffer={editing?.sessionExerciseId === e.id ? editing.buffer : null}
              upNextSetId={upNextSetId}
              onMenu={c.exerciseMenu}
              onAddSet={c.addSet}
              onNoteMenu={c.noteMenu}
              onSkipToggle={c.skipToggle}
              suggestion={suggestions.get(e.id) ?? null}
              onSuggestion={showSuggestion}
              onFocusCell={c.focusCell}
              onToggleComplete={c.toggleComplete}
              onSetMenu={c.setMenu}
              onCopyPrevious={c.copyPrevious}
            />
          );
        })}

        <Button
          label="Add exercises"
          variant="secondary"
          size="lg"
          onPress={() =>
            router.push({
              pathname: '/exercises/pick',
              params: { target: 'session', sessionId: session.id },
            })
          }
          testID="add-exercises"
        />

        {session.notes.length ? (
          <View style={styles.notes}>
            {session.notes.map((n) => (
              <Pressable
                key={n.id}
                role="button"
                onPress={() => c.noteMenu(n.id)}
                style={styles.note}
                aria-label={`Workout note: ${n.body}`}
              >
                <Text variant="caption" tone="secondary">
                  {NOTE_CATEGORY_LABELS[n.category].toUpperCase()}
                </Text>
                <Text variant="bodySmall">{n.body}</Text>
              </Pressable>
            ))}
          </View>
        ) : null}
      </ScrollView>

      {editing && editingSpec ? (
        <Keypad
          title={`${FIELD_TITLES[editing.field]}${editing.field === 'weight' ? ` (${editing.unit})` : ''}`}
          value={editing.buffer}
          placeholder="–"
          allowDecimal={editingSpec.decimals > 0}
          stepLabel={String(editingSpec.step)}
          onKey={c.pressKey}
          onStep={c.step}
          onNext={c.next}
          onDone={c.done}
          unitSwitch={
            editing.field === 'weight'
              ? {
                  unit: editing.unit,
                  onChange: c.setEntryUnit,
                  hint: conversionHint(editing.buffer, editing.unit, unit),
                }
              : undefined
          }
          onPlates={
            editing.field === 'weight' && editingExercise?.equipment === 'barbell'
              ? c.openPlates
              : undefined
          }
        />
      ) : null}
      <RestTimerBar />
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  unitButton: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 2,
    minHeight: 44,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
  },
  unitButtonPressed: { opacity: 0.7 },
  root: { flex: 1, backgroundColor: colors.bg },
  flex: { flex: 1 },
  headerRow: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
  titleArea: { flex: 1 },
  stats: {
    paddingHorizontal: spacing.lg,
    paddingBottom: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  list: { padding: spacing.md, gap: spacing.md, paddingBottom: spacing.xxl * 2 },
  notes: { gap: spacing.sm },
  paused: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    alignSelf: 'flex-start',
    marginLeft: spacing.lg,
    marginBottom: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: 4,
    borderRadius: radius.pill,
    backgroundColor: colors.surface2,
  },
  pausedText: { color: colors.warning },
  note: { padding: spacing.md, borderRadius: radius.md, backgroundColor: colors.surface, gap: 2 },
});

/** Crash screen for this route (see RouteErrorBoundary). */
export { RouteErrorBoundary as ErrorBoundary } from '@/features/errors/RouteErrorBoundary';
