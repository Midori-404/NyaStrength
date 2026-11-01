import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { LoadType } from '@/core/domain/enums';
import { displayWeight, type WeightUnit } from '@/core/units/units';
import type { SessionSetView } from '@/data/repositories/sessionRepository';
import { Text, colors, radius, spacing, touch } from '@/ui';
import { formatDuration, SET_TYPE_SHORT } from './format';
import type { SetField } from './keypad';

export type Columns = {
  load: boolean;
  reps: boolean;
  duration: boolean;
  rir: boolean;
  rpe: boolean;
};

export function columnsFor(loadType: LoadType, showRir: boolean, showRpe: boolean): Columns {
  const duration = loadType === 'duration';
  return {
    load: !duration,
    reps: !duration,
    duration,
    rir: showRir && !duration,
    rpe: showRpe && !duration,
  };
}

export function visibleFields(c: Columns): SetField[] {
  const f: SetField[] = [];
  if (c.load) f.push('weight');
  if (c.reps) f.push('reps');
  if (c.duration) f.push('duration');
  if (c.rir) f.push('rir');
  if (c.rpe) f.push('rpe');
  return f;
}

type Suggestion = { weightKg: number | null; reps: number | null; durationSeconds: number | null };

export type SetRowProps = {
  set: SessionSetView;
  index: number;
  workingIndex: number;
  sessionExerciseId: string;
  unit: WeightUnit;
  columns: Columns;
  previousLabel: string;
  suggestion: Suggestion;
  editingField: SetField | null;
  editingBuffer: string | null;
  upNext: boolean;
  onFocusCell: (setId: string, sessionExerciseId: string, field: SetField) => void;
  onToggleComplete: (setId: string, sessionExerciseId: string) => void;
  onSetMenu: (setId: string, sessionExerciseId: string) => void;
  onCopyPrevious: (setId: string, sessionExerciseId: string) => void;
};

function Cell({
  field,
  label,
  value,
  placeholder,
  editing,
  completed,
  onPress,
  flex,
}: {
  field: SetField;
  label: string;
  value: string | null;
  placeholder: string;
  editing: boolean;
  completed: boolean;
  onPress: () => void;
  flex?: number;
}) {
  return (
    <Pressable
      role="button"
      aria-label={`${label}: ${value ?? `empty, suggested ${placeholder}`}`}
      onPress={onPress}
      style={[
        styles.cell,
        flex ? { flex } : null,
        editing && styles.cellEditing,
        completed && styles.cellCompleted,
      ]}
      testID={`cell-${field}`}
    >
      <Text
        variant="body"
        numeric
        tone={value !== null ? 'primary' : 'tertiary'}
        style={value !== null ? styles.cellValue : undefined}
        numberOfLines={1}
        // Cells are narrow: grow with large system text, but shrink to fit rather than clip.
        maxFontSizeMultiplier={1.3}
        adjustsFontSizeToFit
        minimumFontScale={0.7}
      >
        {value ?? placeholder}
      </Text>
    </Pressable>
  );
}

const shallowEqual = (a: object, b: object) => {
  const ka = Object.keys(a) as (keyof typeof a)[];
  return ka.length === Object.keys(b).length && ka.every((k) => a[k] === b[k]);
};

/**
 * Props are equal when everything is identical, except `columns` and `suggestion`, which are
 * small value objects rebuilt on every render of the card: those are compared by value. This
 * lets completing one set re-render only the rows that actually changed.
 */
export function setRowPropsEqual(a: SetRowProps, b: SetRowProps): boolean {
  for (const key of Object.keys(a) as (keyof SetRowProps)[]) {
    if (key === 'columns' || key === 'suggestion') {
      if (!shallowEqual(a[key], b[key])) return false;
    } else if (a[key] !== b[key]) {
      return false;
    }
  }
  return Object.keys(a).length === Object.keys(b).length;
}

export const SetRow = memo(function SetRow(p: SetRowProps) {
  const { set, columns: c, unit } = p;
  const done = set.isCompleted;
  const editing = (f: SetField) => p.editingField === f;
  const shown = (f: SetField, stored: string | null) =>
    editing(f) ? p.editingBuffer || null : stored;
  const label =
    set.setType === 'working' ? String(p.workingIndex + 1) : SET_TYPE_SHORT[set.setType];
  const focus = (f: SetField) => () => p.onFocusCell(set.id, p.sessionExerciseId, f);

  return (
    <View
      style={[styles.row, done && styles.rowDone, p.upNext && !done && styles.rowNext]}
      testID={`set-row-${p.index}`}
    >
      <Pressable
        role="button"
        aria-label={`Set ${p.index + 1} options`}
        onPress={() => p.onSetMenu(set.id, p.sessionExerciseId)}
        style={styles.setLabel}
      >
        <Text variant="label" numeric tone={set.setType === 'working' ? 'primary' : 'accent'}>
          {label}
        </Text>
      </Pressable>
      <Pressable
        role="button"
        aria-label={`Previous: ${p.previousLabel}. Copy to this set`}
        onPress={() => p.onCopyPrevious(set.id, p.sessionExerciseId)}
        style={styles.previous}
      >
        <Text variant="bodySmall" tone="tertiary" numeric numberOfLines={1}>
          {p.previousLabel}
        </Text>
      </Pressable>
      {c.load ? (
        <Cell
          field="weight"
          label="Weight"
          value={shown('weight', set.weightKg === null ? null : displayWeight(set.weightKg, unit))}
          placeholder={
            p.suggestion.weightKg === null ? '–' : displayWeight(p.suggestion.weightKg, unit)
          }
          editing={editing('weight')}
          completed={done}
          onPress={focus('weight')}
          flex={1.3}
        />
      ) : null}
      {c.reps ? (
        <Cell
          field="reps"
          label="Reps"
          value={shown('reps', set.reps === null ? null : String(set.reps))}
          placeholder={p.suggestion.reps === null ? '–' : String(p.suggestion.reps)}
          editing={editing('reps')}
          completed={done}
          onPress={focus('reps')}
        />
      ) : null}
      {c.duration ? (
        <Cell
          field="duration"
          label="Seconds"
          value={shown(
            'duration',
            set.durationSeconds === null ? null : String(set.durationSeconds),
          )}
          placeholder={
            p.suggestion.durationSeconds === null ? '–' : String(p.suggestion.durationSeconds)
          }
          editing={editing('duration')}
          completed={done}
          onPress={focus('duration')}
          flex={2}
        />
      ) : null}
      {c.rir ? (
        <Cell
          field="rir"
          label="Reps in reserve"
          value={shown('rir', set.rir === null ? null : String(set.rir))}
          placeholder="–"
          editing={editing('rir')}
          completed={done}
          onPress={focus('rir')}
          flex={0.8}
        />
      ) : null}
      {c.rpe ? (
        <Cell
          field="rpe"
          label="RPE"
          value={shown('rpe', set.rpe === null ? null : String(set.rpe))}
          placeholder="–"
          editing={editing('rpe')}
          completed={done}
          onPress={focus('rpe')}
          flex={0.8}
        />
      ) : null}
      <Pressable
        role="checkbox"
        aria-checked={done}
        aria-label={
          done ? `Set ${p.index + 1} completed. Tap to undo` : `Complete set ${p.index + 1}`
        }
        onPress={() => p.onToggleComplete(set.id, p.sessionExerciseId)}
        hitSlop={4}
        style={[styles.check, done && styles.checkDone]}
        testID={`complete-${p.index}`}
      >
        <Ionicons name="checkmark" size={22} color={done ? colors.onAccent : colors.textTertiary} />
      </Pressable>
    </View>
  );
}, setRowPropsEqual);

export function ColumnHeader({
  columns: c,
  loadLabel,
}: {
  columns: Columns;
  loadLabel: string | null;
}) {
  return (
    <View style={[styles.row, styles.header]}>
      <Text variant="caption" tone="tertiary" style={styles.setLabelHead} align="center">
        SET
      </Text>
      <Text variant="caption" tone="tertiary" style={styles.previousHead}>
        PREVIOUS
      </Text>
      {c.load ? (
        <Text
          variant="caption"
          tone="tertiary"
          style={[styles.headCell, { flex: 1.3 }]}
          align="center"
        >
          {(loadLabel ?? '').toUpperCase()}
        </Text>
      ) : null}
      {c.reps ? (
        <Text variant="caption" tone="tertiary" style={styles.headCell} align="center">
          REPS
        </Text>
      ) : null}
      {c.duration ? (
        <Text
          variant="caption"
          tone="tertiary"
          style={[styles.headCell, { flex: 2 }]}
          align="center"
        >
          SECONDS
        </Text>
      ) : null}
      {c.rir ? (
        <Text
          variant="caption"
          tone="tertiary"
          style={[styles.headCell, { flex: 0.8 }]}
          align="center"
        >
          RIR
        </Text>
      ) : null}
      {c.rpe ? (
        <Text
          variant="caption"
          tone="tertiary"
          style={[styles.headCell, { flex: 0.8 }]}
          align="center"
        >
          RPE
        </Text>
      ) : null}
      <View style={styles.checkSpace}>
        <Ionicons name="checkmark" size={16} color={colors.textTertiary} />
      </View>
    </View>
  );
}

export { formatDuration };

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    minHeight: touch.setRow,
    paddingHorizontal: spacing.sm,
    borderRadius: radius.sm,
  },
  header: { minHeight: 28 },
  rowDone: { backgroundColor: colors.accentMuted },
  rowNext: { borderLeftWidth: 3, borderLeftColor: colors.accent, paddingLeft: spacing.sm - 3 },
  setLabel: { width: 28, alignItems: 'center', justifyContent: 'center', height: 44 },
  previous: { flex: 1.4, justifyContent: 'center', height: 44 },
  headCell: { flex: 1 },
  setLabelHead: { width: 28 },
  previousHead: { flex: 1.4 },
  cell: {
    flex: 1,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: 2,
  },
  cellEditing: { borderWidth: 2, borderColor: colors.accent },
  cellCompleted: { backgroundColor: 'transparent' },
  cellValue: { fontWeight: '600' },
  check: {
    width: 44,
    height: 40,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkDone: { backgroundColor: colors.accent },
  checkSpace: { width: 44, alignItems: 'center' },
});
