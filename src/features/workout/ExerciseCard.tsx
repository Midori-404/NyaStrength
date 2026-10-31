import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { suggestedValues } from '@/core/session/session';
import type { WeightUnit } from '@/core/units/units';
import type { SessionExerciseView } from '@/data/repositories/sessionRepository';
import { NOTE_CATEGORY_LABELS } from '@/core/domain/workout';
import { Button, IconButton, Tag, Text, colors, radius, spacing } from '@/ui';
import { formatDuration, formatPrevious, loadColumnLabel } from './format';
import { ColumnHeader, SetRow, columnsFor, type SetRowProps } from './SetRow';
import type { SetField } from './keypad';

export type ExerciseCardProps = {
  exercise: SessionExerciseView;
  unit: WeightUnit;
  showRir: boolean;
  showRpe: boolean;
  supersetLabel: string | null;
  defaultRestSeconds: number;
  editingSetId: string | null;
  editingField: SetField | null;
  editingBuffer: string | null;
  upNextSetId: string | null;
  onMenu: (exercise: SessionExerciseView) => void;
  onAddSet: (sessionExerciseId: string) => void;
  onNoteMenu: (noteId: string, sessionExerciseId: string) => void;
  onSkipToggle: (sessionExerciseId: string, skipped: boolean) => void;
} & Pick<SetRowProps, 'onFocusCell' | 'onToggleComplete' | 'onSetMenu' | 'onCopyPrevious'>;

export const ExerciseCard = memo(function ExerciseCard(p: ExerciseCardProps) {
  const e = p.exercise;
  const columns = columnsFor(e.loadType, p.showRir, p.showRpe);
  let working = 0;

  return (
    <View
      style={[styles.card, p.supersetLabel ? styles.superset : null, e.skipped && styles.skipped]}
      testID={`exercise-card-${e.name}`}
    >
      <View style={styles.header}>
        <Pressable
          role="link"
          aria-label={`${e.name} details`}
          onPress={() => router.push(`/exercises/${e.exerciseId}`)}
          style={styles.titleArea}
        >
          <View style={styles.tags}>
            {p.supersetLabel ? <Tag label={p.supersetLabel} tone="accent" /> : null}
            {e.skipped ? <Tag label="Skipped" /> : null}
          </View>
          <Text variant="title" numberOfLines={2}>
            {e.name}
          </Text>
          <Text variant="caption" tone="tertiary">
            Rest {formatDuration(e.restSeconds ?? p.defaultRestSeconds)}
          </Text>
        </Pressable>
        <IconButton
          icon="ellipsis-horizontal"
          accessibilityLabel={`${e.name} options`}
          onPress={() => p.onMenu(e)}
        />
      </View>

      {e.notes.map((n) => (
        <Pressable
          key={n.id}
          role="button"
          aria-label={`Note: ${n.body}. Edit`}
          onPress={() => p.onNoteMenu(n.id, e.id)}
          style={styles.note}
        >
          <Text variant="caption" tone={n.category === 'injury' ? 'danger' : 'secondary'}>
            {NOTE_CATEGORY_LABELS[n.category].toUpperCase()}
          </Text>
          <Text variant="bodySmall">{n.body}</Text>
        </Pressable>
      ))}

      {e.skipped ? (
        <Button
          label="Unskip exercise"
          variant="ghost"
          onPress={() => p.onSkipToggle(e.id, false)}
        />
      ) : (
        <>
          <ColumnHeader columns={columns} loadLabel={loadColumnLabel(e.loadType, p.unit)} />
          {e.sets.map((set, index) => {
            const workingIndex = set.setType === 'warmup' ? -1 : working++;
            const isEditing = p.editingSetId === set.id;
            return (
              <SetRow
                key={set.id}
                set={set}
                index={index}
                workingIndex={workingIndex}
                sessionExerciseId={e.id}
                unit={p.unit}
                columns={columns}
                previousLabel={formatPrevious(e.previous[index], e.loadType, p.unit)}
                suggestion={suggestedValues(index, e.previous, set)}
                editingField={isEditing ? p.editingField : null}
                editingBuffer={isEditing ? p.editingBuffer : null}
                upNext={p.upNextSetId === set.id}
                onFocusCell={p.onFocusCell}
                onToggleComplete={p.onToggleComplete}
                onSetMenu={p.onSetMenu}
                onCopyPrevious={p.onCopyPrevious}
              />
            );
          })}
          <Button
            label="Add set"
            variant="ghost"
            onPress={() => p.onAddSet(e.id)}
            testID={`add-set-${e.name}`}
          />
        </>
      )}
    </View>
  );
});

const styles = StyleSheet.create({
  card: {
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingVertical: spacing.md,
    paddingHorizontal: spacing.xs,
    gap: spacing.xs,
  },
  superset: { borderLeftWidth: 3, borderLeftColor: colors.accent },
  skipped: { opacity: 0.6 },
  header: { flexDirection: 'row', alignItems: 'flex-start', paddingHorizontal: spacing.sm },
  titleArea: { flex: 1, gap: 2 },
  tags: { flexDirection: 'row', gap: spacing.xs },
  note: {
    marginHorizontal: spacing.sm,
    padding: spacing.sm,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    gap: 2,
  },
});
