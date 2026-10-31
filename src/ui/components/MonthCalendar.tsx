import { addMonths, format, startOfDay } from 'date-fns';
import { memo, useMemo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { dayKey, monthGrid, weekdayInitials } from '@/core/analytics/analytics';
import { useToday } from '@/lib/hooks/useToday';
import { colors, radius, spacing } from '../theme/tokens';
import { IconButton } from './IconButton';
import { Text } from './Text';

export type MonthCalendarProps = {
  month: number;
  onMonthChange: (month: number) => void;
  weekStartsOn: 0 | 1 | 6;
  /** Day key → intensity 0..1 (shade = sequential, one hue). Days present have workouts. */
  markers?: ReadonlyMap<string, number>;
  selected?: string | null;
  range?: { from: number; to: number } | null;
  onSelectDay: (date: number) => void;
  /** Disallow days after today (e.g. custom ranges). */
  maxDate?: number;
  testID?: string;
};

/** Month grid. Workout days are shaded by volume with the accent at increasing opacity. */
export const MonthCalendar = memo(function MonthCalendar({
  month,
  onMonthChange,
  weekStartsOn,
  markers,
  selected,
  range,
  onSelectDay,
  maxDate,
  testID,
}: MonthCalendarProps) {
  const now = useToday();
  const weeks = useMemo(() => monthGrid(month, weekStartsOn, now), [month, weekStartsOn, now]);
  const fromKey = range ? dayKey(range.from) : null;
  const toKey = range ? dayKey(range.to) : null;
  const canGoNext = !maxDate || addMonths(month, 1) <= new Date(maxDate);

  return (
    <View testID={testID}>
      <View style={styles.header}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel="Previous month"
          onPress={() => onMonthChange(addMonths(month, -1).getTime())}
        />
        <Text variant="title" style={styles.title} aria-live="polite">
          {format(month, 'MMMM yyyy')}
        </Text>
        <IconButton
          icon="chevron-forward"
          accessibilityLabel="Next month"
          onPress={() => onMonthChange(addMonths(month, 1).getTime())}
          disabled={!canGoNext}
        />
      </View>
      <View style={styles.row}>
        {weekdayInitials(weekStartsOn).map((d, i) => (
          <Text key={i} variant="caption" tone="tertiary" style={styles.weekday}>
            {d}
          </Text>
        ))}
      </View>
      {weeks.map((week, w) => (
        <View key={w} style={styles.row}>
          {week.map((day) => {
            const intensity = markers?.get(day.key);
            const isSelected = selected === day.key;
            const inRange = range
              ? day.date >= startOfDay(range.from).getTime() && day.date <= range.to
              : false;
            const isEdge = day.key === fromKey || day.key === toKey;
            const disabled = maxDate !== undefined && day.date > maxDate;
            return (
              <Pressable
                key={day.key}
                role="button"
                aria-label={`${format(day.date, 'EEEE d MMMM')}${intensity !== undefined ? ', workout' : ''}`}
                aria-selected={isSelected || isEdge}
                disabled={disabled}
                onPress={() => onSelectDay(day.date)}
                style={styles.cell}
                testID={`day-${day.key}`}
              >
                <View
                  style={[
                    styles.day,
                    inRange && styles.inRange,
                    intensity !== undefined && {
                      backgroundColor: `rgba(200, 240, 74, ${0.25 + 0.75 * intensity})`,
                    },
                    (isSelected || isEdge) && styles.selected,
                    day.isToday && !isSelected && styles.today,
                  ]}
                >
                  <Text
                    variant="bodySmall"
                    numeric
                    tone={
                      intensity !== undefined && intensity > 0.35
                        ? 'onAccent'
                        : day.inMonth
                          ? 'primary'
                          : 'tertiary'
                    }
                    style={disabled ? styles.disabled : undefined}
                  >
                    {format(day.date, 'd')}
                  </Text>
                </View>
              </Pressable>
            );
          })}
        </View>
      ))}
    </View>
  );
});

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center' },
  title: { flex: 1, textAlign: 'center' },
  row: { flexDirection: 'row' },
  weekday: { flex: 1, textAlign: 'center', paddingVertical: spacing.xs },
  cell: { flex: 1, aspectRatio: 1, padding: 2 },
  day: { flex: 1, borderRadius: radius.sm, alignItems: 'center', justifyContent: 'center' },
  inRange: { backgroundColor: colors.accentMuted },
  selected: { borderWidth: 2, borderColor: colors.text },
  today: { borderWidth: 1, borderColor: colors.accent },
  disabled: { opacity: 0.3 },
});
