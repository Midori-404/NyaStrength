import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDurationLong } from '@/core/session/session';
import { formatVolume, type WeightUnit } from '@/core/units/units';
import type { HistoryItem } from '@/data/repositories/historyRepository';
import { Text, colors, fonts, spacing, touch } from '@/ui';

/**
 * One finished workout in two lines: name (+ records), then when · how long · volume. The
 * exercises are listed only when asked (a search or filter, to show why it matched).
 */
export const HistoryRow = memo(function HistoryRow({
  item,
  unit,
  showExercises = false,
}: {
  item: HistoryItem;
  unit: WeightUnit;
  showExercises?: boolean;
}) {
  return (
    <Pressable
      role="button"
      aria-label={`${item.name}, ${format(item.startedAt, 'EEEE d MMMM yyyy')}`}
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: item.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`history-row-${item.name}`}
    >
      <View style={styles.titleRow}>
        <Text variant="body" numberOfLines={1} style={styles.name}>
          {item.name}
        </Text>
        {item.recordCount > 0 ? (
          <View style={styles.pr} aria-label={`${item.recordCount} personal records`}>
            <Ionicons name="trophy" size={14} color={colors.prGold} />
            <Text variant="caption" tone="gold">
              {item.recordCount}
            </Text>
          </View>
        ) : null}
      </View>
      <Text variant="caption" tone="secondary" numeric numberOfLines={1}>
        {format(item.startedAt, 'EEE d MMM')} · {formatDurationLong(item.durationMs)} ·{' '}
        {formatVolume(item.totalVolumeKg, unit)} {unit}
      </Text>
      {showExercises ? (
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {item.exerciseNames.join(', ') || 'No exercises'}
        </Text>
      ) : null}
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    gap: 2,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: touch.min + 12,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  name: { flex: 1, fontFamily: fonts.medium },
  pr: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
