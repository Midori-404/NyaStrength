import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { formatDurationLong } from '@/core/session/session';
import { formatVolume, type WeightUnit } from '@/core/units/units';
import type { HistoryItem } from '@/data/repositories/historyRepository';
import { Text, colors, spacing, touch } from '@/ui';

export const HistoryRow = memo(function HistoryRow({
  item,
  unit,
}: {
  item: HistoryItem;
  unit: WeightUnit;
}) {
  return (
    <Pressable
      role="button"
      aria-label={`${item.name}, ${format(item.startedAt, 'EEEE d MMMM yyyy')}`}
      onPress={() => router.push({ pathname: '/history/[id]', params: { id: item.id } })}
      style={({ pressed }) => [styles.row, pressed && styles.pressed]}
      testID={`history-row-${item.name}`}
    >
      <View style={styles.date}>
        <Text variant="caption" tone="secondary">
          {format(item.startedAt, 'MMM').toUpperCase()}
        </Text>
        <Text variant="heading">{format(item.startedAt, 'd')}</Text>
      </View>
      <View style={styles.texts}>
        <View style={styles.titleRow}>
          <Text variant="label" numberOfLines={1} style={styles.flex}>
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
        <Text variant="caption" tone="secondary" numeric>
          {format(item.startedAt, 'EEE HH:mm')} · {formatDurationLong(item.durationMs)} ·{' '}
          {formatVolume(item.totalVolumeKg, unit)} {unit}
        </Text>
        <Text variant="caption" tone="tertiary" numberOfLines={1}>
          {item.exerciseNames.join(', ') || 'No exercises'}
        </Text>
      </View>
    </Pressable>
  );
});

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.md,
    minHeight: touch.min + 16,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  pressed: { backgroundColor: colors.surface },
  date: { width: 40, alignItems: 'center' },
  texts: { flex: 1, gap: 2 },
  titleRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  pr: { flexDirection: 'row', alignItems: 'center', gap: 2 },
});
