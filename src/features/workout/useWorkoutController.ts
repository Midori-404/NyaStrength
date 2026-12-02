import { router } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef } from 'react';

import { NOTE_CATEGORIES, SET_TYPES, type NoteCategory } from '@/core/domain/enums';
import { NOTE_CATEGORY_LABELS } from '@/core/domain/workout';
import { estimate1rm } from '@/core/e1rm/e1rm';
import type { SuggestionOption } from '@/core/overload/overload';
import { afterSetCompleted, suggestedValues } from '@/core/session/session';
import {
  defaultIncrement,
  displayWeight,
  formatNumber,
  fromKg,
  type WeightUnit,
} from '@/core/units/units';
import { useRepositories } from '@/data/RepositoryProvider';
import { useSessionActions } from '@/data/queries/sessions';
import type { Profile } from '@/data/repositories/profileRepository';
import type { SessionExerciseView, SessionView } from '@/data/repositories/sessionRepository';
import { useServices } from '@/features/boot/ServicesProvider';
import { ValidationError } from '@/lib/errors';
import { feedback } from '@/services/feedback';
import { dialogs, toast } from '@/ui';
import { SET_TYPE_LABELS, formatDuration } from './format';
import {
  applyKey,
  displayValue,
  fieldSpec,
  nextField,
  parseBuffer,
  stepBuffer,
  toBuffer,
  toPatch,
  type Key,
  type SetField,
  sameAsStored,
  switchEntryUnit,
} from './keypad';
import { columnsFor, visibleFields } from './SetRow';
import { useWorkoutUi, type EditingCell } from './uiStore';

const COMMIT_DELAY_MS = 400;
const REST_CHOICES = [null, 30, 45, 60, 90, 120, 150, 180, 240, 300];

function findSet(session: SessionView | null, setId: string) {
  if (!session) return null;
  for (const exercise of session.exercises) {
    const index = exercise.sets.findIndex((s) => s.id === setId);
    if (index >= 0) return { exercise, set: exercise.sets[index]!, index };
  }
  return null;
}

export function useWorkoutController(session: SessionView | null, profile: Profile | undefined) {
  const repos = useRepositories();
  const actions = useSessionActions();
  const { restTimer } = useServices();
  // The workout's own unit (gyms differ); the profile's for workouts without one.
  const unit: WeightUnit = session?.unit ?? profile?.unitSystem ?? 'kg';
  const prefs = profile?.trainingPrefs;
  const defaultRest = profile?.defaultRestSeconds ?? 120;

  // Latest values for callbacks without re-creating them on every render.
  const sessionRef = useRef(session);
  const profileRef = useRef(profile);
  useLayoutEffect(() => {
    sessionRef.current = session;
    profileRef.current = profile;
  });
  const timer = useRef<ReturnType<typeof setTimeout> | null>(null);

  /** −/+ step for an exercise's weight, in `u` (the unit being entered). */
  const weightStep = useCallback((exercise: SessionExerciseView, u: WeightUnit) => {
    if (exercise.incrementKg) return Number(formatNumber(fromKg(exercise.incrementKg, u), 2));
    // Custom increments are set in the profile's unit; another unit uses its usual step.
    const custom =
      u === (profileRef.current?.unitSystem ?? 'kg')
        ? profileRef.current?.equipment.increments[exercise.equipment]
        : undefined;
    return custom ?? defaultIncrement(u, exercise.equipment);
  }, []);

  const specFor = useCallback(
    (exercise: SessionExerciseView, field: SetField, u: WeightUnit = unit) =>
      fieldSpec(field, u, weightStep(exercise, u)),
    [unit, weightStep],
  );

  const clearTimer = () => {
    if (timer.current) {
      clearTimeout(timer.current);
      timer.current = null;
    }
  };

  /** Writes one cell's buffer to the database if it changed. */
  const commitCell = useCallback(
    async (cell: EditingCell | null) => {
      if (!cell) return;
      const found = findSet(sessionRef.current, cell.setId);
      if (!found) return;
      const spec = specFor(found.exercise, cell.field, cell.unit);
      const value = cell.buffer === '' ? null : parseBuffer(cell.buffer, spec);
      if (cell.buffer !== '' && value === null) {
        toast.show('That value is out of range', { tone: 'error' });
        return;
      }
      const current = displayValue(cell.field, found.set, cell.unit);
      if (sameAsStored(value, current, spec.decimals)) return;
      try {
        await actions.updateSet(cell.setId, toPatch(cell.field, value, cell.unit));
      } catch (error) {
        toast.error(error);
      }
    },
    [actions, specFor],
  );

  /** Flushes the cell being edited (keeps the keypad open). */
  const commit = useCallback(async () => {
    clearTimer();
    await commitCell(useWorkoutUi.getState().editing);
  }, [commitCell]);

  /**
   * Closes the keypad. The UI state changes SYNCHRONOUSLY and the old value is saved in the
   * background, so a key tapped while the database is busy can never land in the wrong field.
   */
  const closeEditing = useCallback(async () => {
    clearTimer();
    const previous = useWorkoutUi.getState().editing;
    useWorkoutUi.getState().setEditing(null);
    await commitCell(previous);
  }, [commitCell]);

  const scheduleCommit = useCallback(() => {
    clearTimer();
    timer.current = setTimeout(() => void commit(), COMMIT_DELAY_MS);
  }, [commit]);

  // Never lose a typed value: flush when the screen goes away.
  useEffect(() => () => void closeEditing(), [closeEditing]);

  const focusCell = useCallback(
    async (setId: string, sessionExerciseId: string, field: SetField) => {
      const found = findSet(sessionRef.current, setId);
      if (!found) return;
      clearTimer();
      const previous = useWorkoutUi.getState().editing;
      // Switch focus first (synchronously), then persist the previous cell.
      useWorkoutUi.getState().setEditing({
        setId,
        sessionExerciseId,
        field,
        buffer: toBuffer(field, found.set, unit),
        fresh: true,
        unit,
      });
      await commitCell(previous);
    },
    [commitCell, unit],
  );

  const pressKey = useCallback(
    (key: Key) => {
      const editing = useWorkoutUi.getState().editing;
      const found = editing && findSet(sessionRef.current, editing.setId);
      if (!editing || !found) return;
      const next = applyKey(
        editing.buffer,
        key,
        editing.fresh,
        specFor(found.exercise, editing.field, editing.unit),
      );
      useWorkoutUi.getState().setBuffer(next);
      scheduleCommit();
    },
    [scheduleCommit, specFor],
  );

  const step = useCallback(
    (direction: 1 | -1) => {
      const editing = useWorkoutUi.getState().editing;
      const found = editing && findSet(sessionRef.current, editing.setId);
      if (!editing || !found) return;
      const suggestion = suggestedValues(found.index, found.exercise.previous, found.set);
      const fallback = displayValue(editing.field, { ...found.set, ...suggestion }, editing.unit);
      const next = stepBuffer(
        editing.buffer,
        direction,
        specFor(found.exercise, editing.field, editing.unit),
        fallback,
      );
      useWorkoutUi.getState().setBuffer(next);
      scheduleCommit();
    },
    [scheduleCommit, specFor],
  );

  const fieldsOf = useCallback(
    (exercise: SessionExerciseView) =>
      visibleFields(columnsFor(exercise.loadType, prefs?.showRir ?? true, prefs?.showRpe ?? false)),
    [prefs?.showRir, prefs?.showRpe],
  );

  const next = useCallback(async () => {
    const editing = useWorkoutUi.getState().editing;
    const found = editing && findSet(sessionRef.current, editing.setId);
    if (!editing || !found) return;
    const fields = fieldsOf(found.exercise);
    const following = nextField(editing.field, fields);
    if (following) return focusCell(editing.setId, editing.sessionExerciseId, following);
    const nextSet = found.exercise.sets[found.index + 1];
    if (nextSet && fields[0]) return focusCell(nextSet.id, found.exercise.id, fields[0]);
    await closeEditing();
  }, [closeEditing, fieldsOf, focusCell]);

  const done = closeEditing;

  /**
   * Live PR feedback: the authoritative records are computed when the workout is finished; this
   * celebrates a set that beats the all-time heaviest set or best e1RM right away.
   */
  const announceRecord = useCallback(
    (
      exercise: SessionExerciseView,
      set: { setType: string; weightKg: number | null; reps: number | null },
    ) => {
      const usesWeight =
        exercise.loadType === 'weight_reps' || exercise.loadType === 'weighted_bodyweight';
      if (!usesWeight || set.setType === 'warmup' || !set.weightKg || !set.reps) return;
      const { maxWeightKg, bestE1rm } = exercise.bests;
      if (maxWeightKg === null) return; // first time: this sets the baseline, not a record
      const ui = useWorkoutUi.getState();
      const seen = ui.announced[exercise.id] ?? {
        weightKg: maxWeightKg,
        e1rm: bestE1rm ?? Infinity,
      };
      const e1rm = estimate1rm(set.weightKg, set.reps, profileRef.current?.e1rmFormula ?? 'epley');
      if (set.weightKg > seen.weightKg + 1e-6) {
        toast.show(
          `🏆 New heaviest set: ${displayWeight(set.weightKg, unit)} ${unit} × ${set.reps}`,
          { tone: 'success' },
        );
        ui.setAnnounced(exercise.id, {
          weightKg: set.weightKg,
          e1rm: Math.max(seen.e1rm, e1rm ?? 0),
        });
      } else if (e1rm !== null && e1rm > seen.e1rm + 1e-6) {
        toast.show(`🏆 New estimated 1RM: ${displayWeight(e1rm, unit, 1)} ${unit}`, {
          tone: 'success',
        });
        ui.setAnnounced(exercise.id, { ...seen, e1rm });
      }
    },
    [unit],
  );

  /** Fills every untouched, unfinished set of an exercise with a suggested weight × reps. */
  const applySuggestion = useCallback(
    async (exercise: SessionExerciseView, option: SuggestionOption) => {
      const targets = exercise.sets.filter(
        (s) => !s.isCompleted && s.weightKg === null && s.reps === null && s.setType !== 'warmup',
      );
      if (targets.length === 0) {
        toast.show('No empty sets to fill');
        return;
      }
      try {
        for (const set of targets)
          await actions.updateSet(set.id, { weightKg: option.weightKg, reps: option.reps });
        toast.show(`Filled ${targets.length} set${targets.length === 1 ? '' : 's'}`);
      } catch (error) {
        toast.error(error);
      }
    },
    [actions],
  );

  const toggleComplete = useCallback(
    async (setId: string, sessionExerciseId: string) => {
      const editing = useWorkoutUi.getState().editing;
      if (editing?.setId === setId) await closeEditing();
      const found = findSet(sessionRef.current, setId);
      if (!found) return;
      if (found.set.isCompleted) {
        try {
          await actions.uncompleteSet(setId);
          toast.show('Set marked as not done');
        } catch (error) {
          toast.error(error);
        }
        return;
      }
      const suggestion = suggestedValues(found.index, found.exercise.previous, found.set);
      try {
        const result = await actions.completeSet(setId, suggestion);
        if (result.alreadyCompleted) return;
        const p = profileRef.current?.trainingPrefs;
        feedback.setCompleted(p?.restTimerHaptics ?? true);
        announceRecord(found.exercise, {
          setType: found.set.setType,
          weightKg: found.set.weightKg ?? suggestion.weightKg,
          reps: found.set.reps ?? suggestion.reps,
        });

        const exercises = (sessionRef.current?.exercises ?? []).map((e) => ({
          ...e,
          sets: e.sets.map((s) => (s.id === setId ? { ...s, isCompleted: true } : s)),
        }));
        const decision = afterSetCompleted(exercises, setId);
        useWorkoutUi.getState().setUpNext(decision.nextSetId);
        if (decision.startRest && (p?.autoStartRestTimer ?? true)) {
          await restTimer
            .getState()
            .start(decision.restSeconds ?? profileRef.current?.defaultRestSeconds ?? 120);
        }
      } catch (error) {
        if (error instanceof ValidationError) {
          toast.show(error.message, { tone: 'error' });
          const missing = Object.keys(error.fieldErrors)[0];
          const field: SetField | null =
            missing === 'weightKg'
              ? 'weight'
              : missing === 'reps'
                ? 'reps'
                : missing === 'durationSeconds'
                  ? 'duration'
                  : null;
          if (field) await focusCell(setId, sessionExerciseId, field);
        } else {
          toast.error(error);
        }
      }
    },
    [actions, announceRecord, closeEditing, focusCell, restTimer],
  );

  const copyPrevious = useCallback(
    async (setId: string) => {
      const found = findSet(sessionRef.current, setId);
      if (!found) return;
      const prev = found.exercise.previous[found.index];
      if (!prev) {
        toast.show('No previous set to copy');
        return;
      }
      try {
        await actions.updateSet(setId, {
          weightKg: prev.weightKg,
          reps: prev.reps,
          durationSeconds: prev.durationSeconds,
        });
      } catch (error) {
        toast.error(error);
      }
    },
    [actions],
  );

  const setMenu = useCallback(
    (setId: string) => {
      const found = findSet(sessionRef.current, setId);
      if (!found) return;
      dialogs.actions({
        title: `Set ${found.index + 1}`,
        actions: [
          ...SET_TYPES.filter((t) => t !== found.set.setType).map((t) => ({
            label: `Mark as ${SET_TYPE_LABELS[t].toLowerCase()}`,
            icon: 'pricetag-outline' as const,
            onPress: () => actions.updateSet(setId, { setType: t }).catch(toast.error),
          })),
          {
            label: 'Delete set',
            icon: 'trash-outline' as const,
            destructive: true,
            onPress: async () => {
              if (found.set.isCompleted) {
                const ok = await dialogs.confirm({
                  title: 'Delete this completed set?',
                  confirmLabel: 'Delete set',
                  destructive: true,
                });
                if (!ok) return;
              }
              if (useWorkoutUi.getState().editing?.setId === setId)
                useWorkoutUi.getState().setEditing(null);
              repos.sessions.removeSet(setId).catch(toast.error);
            },
          },
        ],
      });
    },
    [actions, repos],
  );

  const addNoteFlow = useCallback(
    async (sessionExerciseId: string | null) => {
      const s = sessionRef.current;
      if (!s) return;
      const category = await new Promise<NoteCategory | null>((resolve) =>
        dialogs.actions({
          title: 'Note about…',
          actions: NOTE_CATEGORIES.map((c) => ({
            label: NOTE_CATEGORY_LABELS[c],
            onPress: () => resolve(c),
          })),
        }),
      );
      if (!category) return;
      const body = await dialogs.prompt({
        title: NOTE_CATEGORY_LABELS[category],
        placeholder: 'Write a note',
        multiline: true,
        validate: (v) => (v.trim() ? null : 'Note is empty'),
      });
      if (body === null) return;
      repos.sessions.addNote(s.id, sessionExerciseId, { category, body }).catch(toast.error);
    },
    [repos],
  );

  const noteMenu = useCallback(
    (noteId: string) => {
      const s = sessionRef.current;
      const note =
        s && [...s.notes, ...s.exercises.flatMap((e) => e.notes)].find((n) => n.id === noteId);
      if (!note) return;
      dialogs.actions({
        title: NOTE_CATEGORY_LABELS[note.category],
        message: note.body,
        actions: [
          {
            label: 'Edit note',
            icon: 'create-outline',
            onPress: async () => {
              const body = await dialogs.prompt({
                title: 'Edit note',
                initialValue: note.body,
                multiline: true,
                validate: (v) => (v.trim() ? null : 'Note is empty'),
              });
              if (body !== null)
                repos.sessions
                  .updateNote(noteId, { category: note.category, body })
                  .catch(toast.error);
            },
          },
          {
            label: 'Delete note',
            icon: 'trash-outline',
            destructive: true,
            onPress: () => repos.sessions.deleteNote(noteId).catch(toast.error),
          },
        ],
      });
    },
    [repos],
  );

  const exerciseMenu = useCallback(
    (exercise: SessionExerciseView) => {
      const list = sessionRef.current?.exercises ?? [];
      const index = list.findIndex((e) => e.id === exercise.id);
      const completed = exercise.sets.filter((s) => s.isCompleted).length;
      dialogs.actions({
        title: exercise.name,
        actions: [
          {
            label: 'Add note',
            icon: 'document-text-outline',
            onPress: () => addNoteFlow(exercise.id),
          },
          {
            label: 'Rest time',
            icon: 'timer-outline',
            onPress: () =>
              dialogs.actions({
                title: 'Rest after each set',
                actions: REST_CHOICES.map((r) => ({
                  label:
                    r === null ? `Default (${formatDuration(defaultRest)})` : formatDuration(r),
                  onPress: () => repos.sessions.setRestSeconds(exercise.id, r).catch(toast.error),
                })),
              }),
          },
          ...(index > 0
            ? [
                {
                  label: 'Move up',
                  icon: 'arrow-up' as const,
                  onPress: () => repos.sessions.moveExercise(exercise.id, -1).catch(toast.error),
                },
              ]
            : []),
          ...(index < list.length - 1
            ? [
                {
                  label: 'Move down',
                  icon: 'arrow-down' as const,
                  onPress: () => repos.sessions.moveExercise(exercise.id, 1).catch(toast.error),
                },
                {
                  label: 'Superset with next exercise',
                  icon: 'link-outline' as const,
                  onPress: () => repos.sessions.linkWithNext(exercise.id).catch(toast.error),
                },
              ]
            : []),
          ...(exercise.supersetGroupId
            ? [
                {
                  label: 'Remove from superset',
                  icon: 'unlink-outline' as const,
                  onPress: () => repos.sessions.unlink(exercise.id).catch(toast.error),
                },
              ]
            : []),
          {
            label: exercise.skipped ? 'Unskip exercise' : 'Skip exercise',
            icon: 'play-skip-forward-outline',
            onPress: () =>
              repos.sessions.setSkipped(exercise.id, !exercise.skipped).catch(toast.error),
          },
          {
            label: 'Remove exercise',
            icon: 'trash-outline',
            destructive: true,
            onPress: async () => {
              if (completed > 0) {
                const ok = await dialogs.confirm({
                  title: `Remove ${exercise.name}?`,
                  message: `${completed} completed set${completed === 1 ? '' : 's'} will be deleted.`,
                  confirmLabel: 'Remove exercise',
                  destructive: true,
                });
                if (!ok) return;
              }
              repos.sessions.removeExercise(exercise.id).catch(toast.error);
            },
          },
        ],
      });
    },
    [addNoteFlow, defaultRest, repos],
  );

  const addSet = useCallback(
    (sessionExerciseId: string) => repos.sessions.addSet(sessionExerciseId).catch(toast.error),
    [repos],
  );
  const skipToggle = useCallback(
    (id: string, skipped: boolean) => repos.sessions.setSkipped(id, skipped).catch(toast.error),
    [repos],
  );

  const openPlates = useCallback(() => {
    const editing = useWorkoutUi.getState().editing;
    const value = editing ? Number(editing.buffer) : NaN;
    const u = editing?.unit ?? unit;
    router.push({
      pathname: '/tools/plates',
      params:
        Number.isFinite(value) && value > 0 ? { target: String(value), unit: u } : { unit: u },
    });
  }, [unit]);

  /** The keypad's kg | lb switch: enter this one weight in the other unit. */
  const setEntryUnit = useCallback(
    (to: WeightUnit) => {
      const editing = useWorkoutUi.getState().editing;
      if (!editing || editing.field !== 'weight' || editing.unit === to) return;
      const buffer = switchEntryUnit(editing.buffer, editing.fresh, editing.unit, to);
      useWorkoutUi.getState().setEditing({ ...editing, buffer, unit: to });
      // Typed digits now mean a different weight: save them. A converted value is unchanged.
      if (!editing.fresh) scheduleCommit();
    },
    [scheduleCommit],
  );

  /** Shows (and enters) this whole workout's weights in another unit. Stored kg don't change. */
  const setWorkoutUnit = useCallback(
    async (to: WeightUnit) => {
      const s = sessionRef.current;
      if (!s || s.unit === to) return;
      await closeEditing();
      try {
        await repos.sessions.setUnit(s.id, to);
        toast.show(
          to === 'kg' ? 'This workout is now in kilograms' : 'This workout is now in pounds',
        );
      } catch (error) {
        toast.error(error);
      }
    },
    [closeEditing, repos],
  );

  return useMemo(
    () => ({
      unit,
      setEntryUnit,
      setWorkoutUnit,
      specFor,
      fieldsOf,
      focusCell,
      pressKey,
      step,
      next,
      done,
      commit,
      toggleComplete,
      copyPrevious,
      setMenu,
      exerciseMenu,
      addNoteFlow,
      noteMenu,
      addSet,
      skipToggle,
      openPlates,
      applySuggestion,
    }),
    [
      applySuggestion,
      setEntryUnit,
      setWorkoutUnit,
      unit,
      specFor,
      fieldsOf,
      focusCell,
      pressKey,
      step,
      next,
      done,
      commit,
      toggleComplete,
      copyPrevious,
      setMenu,
      exerciseMenu,
      addNoteFlow,
      noteMenu,
      addSet,
      skipToggle,
      openPlates,
    ],
  );
}
