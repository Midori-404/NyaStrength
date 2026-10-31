import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { WeightUnit } from '@/core/units/units';
import type { RecordView } from '@/data/repositories/sessionRepository';
import { Text, colors, spacing } from '@/ui';
import { formatPrevious, formatRecordValue, recordTitle } from './format';

/** One personal record: gold trophy (reserved PR colour) + what, value, previous, date. */
export const RecordRow = memo(function RecordRow({
  record,
  unit,
  showExercise = true,
  showDate = true,
  onPress,
  divider = true,
}: {
  record: RecordView;
  unit: WeightUnit;
  showExercise?: boolean;
  showDate?: boolean;
  onPress?: () => void;
  divider?: boolean;
}) {
  const previous = formatPrevious(record, unit);
  const body = (
    <View style={[styles.row, divider && styles.divider]}>
      <Ionicons name="trophy" size={20} color={colors.prGold} />
      <View style={styles.texts}>
        <Text variant="caption" tone="secondary">
          {recordTitle(record).toUpperCase()}
          {showExercise ? ` · ${record.exerciseName}` : ''}
        </Text>
        <Text variant="label" numeric>
          {formatRecordValue(record, unit)}
        </Text>
        {previous || showDate ? (
          <Text variant="caption" tone="tertiary">
            {[previous, showDate ? format(record.achievedAt, 'd MMM yyyy') : null]
              .filter(Boolean)
              .join(' · ')}
          </Text>
        ) : null}
      </View>
    </View>
  );
  if (!onPress) return body;
  return (
    <Pressable role="button" onPress={onPress} style={({ pressed }) => pressed && styles.pressed}>
      {body}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', gap: spacing.md, paddingVertical: spacing.sm, alignItems: 'center' },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  texts: { flex: 1, gap: 2 },
  pressed: { opacity: 0.7 },
});
