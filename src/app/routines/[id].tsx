import { router, useLocalSearchParams, usePreventRemove } from 'expo-router';
import { useEffect, useMemo, useRef, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { supersetLabels, blockKind, BLOCK_KIND_LABELS } from '@/core/session/session';
import { useRepositories } from '@/data/RepositoryProvider';
import { useProfile } from '@/data/queries/profile';
import { usePrograms, useTemplate } from '@/data/queries/routines';
import { toTemplateDraft, useRoutineDraft } from '@/features/routines/draftStore';
import { RoutineExerciseEditor } from '@/features/routines/RoutineExerciseEditor';
import {
  Button,
  Chip,
  EmptyState,
  ErrorState,
  Screen,
  SectionHeader,
  Text,
  TextField,
  colors,
  dialogs,
  spacing,
  toast,
} from '@/ui';

export default function RoutineBuilderScreen() {
  const { id, programId } = useLocalSearchParams<{ id: string; programId?: string }>();
  const isNew = id === 'new';
  const repos = useRepositories();
  const template = useTemplate(isNew ? undefined : id);
  const programs = usePrograms();
  const profile = useProfile();
  const draft = useRoutineDraft((s) => s.draft);
  const dirty = useRoutineDraft((s) => s.dirty);
  const savedKeys = useRoutineDraft((s) => s.savedKeys);
  const [routineNoteOpen, setRoutineNoteOpen] = useState(false);
  const [saving, setSaving] = useState(false);
  const [error, setError] = useState<string | null>(null);
  const loadedFor = useRef<string | null>(null);
  const [leaving, setLeaving] = useState(false);
  const pendingLeave = useRef<(() => void) | null>(null);

  // Load the draft once per routine (not on every refetch, so edits are not overwritten).
  useEffect(() => {
    if (loadedFor.current === id) return;
    if (isNew) {
      useRoutineDraft.getState().load(null, programId ?? null);
      loadedFor.current = id;
    } else if (template.data) {
      useRoutineDraft.getState().load(template.data);
      loadedFor.current = id;
    }
  }, [id, isNew, programId, template.data]);

  useEffect(() => () => useRoutineDraft.getState().reset(), []);

  // Ask before discarding unsaved changes (back button, swipe, hardware back, browser back).
  usePreventRemove(dirty && !leaving, ({ repeat }) => {
    void dialogs
      .confirm({
        title: 'Discard changes?',
        message: 'Your edits to this routine have not been saved.',
        confirmLabel: 'Discard',
        destructive: true,
      })
      .then((ok) => {
        if (ok) {
          pendingLeave.current = repeat;
          setLeaving(true);
        }
      });
  });
  // Navigation continues only after prevention is switched off (next render).
  useEffect(() => {
    if (leaving && pendingLeave.current) {
      const go = pendingLeave.current;
      pendingLeave.current = null;
      go();
    }
  }, [leaving]);

  const labels = useMemo(
    () =>
      supersetLabels(
        draft?.exercises.map((e) => ({ id: e.key, supersetGroupId: e.supersetGroupId })) ?? [],
      ),
    [draft?.exercises],
  );

  if (template.isError)
    return (
      <Screen title="" back>
        <ErrorState
          title="Couldn't load this routine"
          error={template.error}
          onRetry={() => void template.refetch()}
        />
      </Screen>
    );
  if (!isNew && template.isSuccess && !template.data) {
    return (
      <Screen title="Routine" back>
        <EmptyState icon="alert-circle-outline" title="Routine not found" />
      </Screen>
    );
  }
  if (!draft)
    return (
      <Screen title="" back>
        {null}
      </Screen>
    );

  const unit = profile.data?.unitSystem ?? 'kg';
  const defaultRest = profile.data?.defaultRestSeconds ?? 120;

  const save = async () => {
    setError(null);
    setSaving(true);
    try {
      await repos.routines.saveTemplate(toTemplateDraft(draft));
      toast.show(isNew ? 'Routine created' : 'Routine saved', { tone: 'success' });
      pendingLeave.current = () => router.back();
      setLeaving(true);
    } catch (e) {
      setError(e instanceof Error ? e.message : String(e));
      setSaving(false);
    }
  };

  return (
    <Screen
      title={isNew ? 'New routine' : 'Edit routine'}
      back
      edges={['top', 'bottom']}
      footer={
        <View style={styles.footer}>
          {error ? (
            <Text variant="bodySmall" tone="danger" role="alert">
              {error}
            </Text>
          ) : null}
          <Button
            label={dirty || isNew ? 'Save routine' : 'Saved'}
            onPress={save}
            loading={saving}
            disabled={!dirty && !isNew}
            fullWidth
            size="lg"
            testID="routine-save"
          />
        </View>
      }
    >
      <TextField
        label="Name"
        value={draft.name}
        onChangeText={(name) => useRoutineDraft.getState().setFields({ name })}
        placeholder="e.g. Push A"
        maxLength={100}
        testID="routine-name"
      />
      <TextField
        label="Day label (optional)"
        value={draft.dayLabel ?? ''}
        onChangeText={(v) => useRoutineDraft.getState().setFields({ dayLabel: v || null })}
        placeholder="e.g. Monday, Day 1"
        maxLength={40}
      />
      {programs.data && programs.data.length > 0 ? (
        <View style={styles.chips}>
          <Chip
            label="No program"
            selected={draft.programId === null}
            onPress={() => useRoutineDraft.getState().setFields({ programId: null })}
          />
          {programs.data.map((p) => (
            <Chip
              key={p.id}
              label={p.name}
              selected={draft.programId === p.id}
              onPress={() => useRoutineDraft.getState().setFields({ programId: p.id })}
            />
          ))}
        </View>
      ) : null}

      <SectionHeader title={`Exercises (${draft.exercises.length})`} />
      {draft.exercises.length === 0 ? (
        <Text variant="bodySmall" tone="tertiary">
          Add exercises, then set target sets, reps, weight and rest. Use an exercise&apos;s menu to
          build supersets, tri-sets or giant sets.
        </Text>
      ) : null}
      {draft.exercises.map((e, i) => {
        const label = labels.get(e.key);
        return (
          <RoutineExerciseEditor
            key={e.key}
            exercise={e}
            index={i}
            count={draft.exercises.length}
            unit={unit}
            defaultRestSeconds={defaultRest}
            showRir={profile.data?.trainingPrefs.showRir ?? false}
            defaultExpanded={!savedKeys.has(e.key)}
            supersetLabel={
              label
                ? `${BLOCK_KIND_LABELS[blockKind(label.size)]} ${label.letter}${label.index + 1}`
                : null
            }
          />
        );
      })}
      <Button
        label="Add exercises"
        variant="secondary"
        onPress={() => router.push({ pathname: '/exercises/pick', params: { target: 'routine' } })}
        testID="routine-add-exercises"
      />

      {routineNoteOpen || draft.notes ? (
        <TextField
          label="Routine notes"
          value={draft.notes ?? ''}
          onChangeText={(v) => useRoutineDraft.getState().setFields({ notes: v || null })}
          multiline
          maxLength={2000}
          autoFocus={routineNoteOpen && !draft.notes}
        />
      ) : (
        <Button
          label="Add routine note"
          variant="ghost"
          onPress={() => setRoutineNoteOpen(true)}
          testID="routine-add-routine-note"
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  chips: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  footer: {
    padding: spacing.lg,
    gap: spacing.sm,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    backgroundColor: colors.bg,
  },
});
