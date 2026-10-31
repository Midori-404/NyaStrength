import { addDays, format, startOfMonth, startOfWeek } from 'date-fns';
import { StyleSheet, View } from 'react-native';

import { currentWeekStreak, dayKey, weekdayInitials } from '@/core/analytics/analytics';
import { formatVolume, type WeightUnit } from '@/core/units/units';
import { useSessionPoints } from '@/data/queries/history';
import { useToday } from '@/lib/hooks/useToday';
import { Card, StatTile, Text, colors, spacing } from '@/ui';

/** This week at a glance (one dot per day) plus month and streak stats. */
export function WeekActivity({
  unit,
  weekStartsOn,
}: {
  unit: WeightUnit;
  weekStartsOn: 0 | 1 | 6;
}) {
  const today = useToday();
  const weekStart = startOfWeek(today, { weekStartsOn }).getTime();
  // Enough history for the streak (a year) and this month's stats.
  const yearAgo = addDays(weekStart, -371).getTime();
  const points =
    useSessionPoints({ from: yearAgo, to: addDays(weekStart, 7).getTime() - 1 }).data ?? [];
  const days = Array.from({ length: 7 }, (_, i) => addDays(weekStart, i).getTime());
  const byDay = new Set(points.map((p) => dayKey(p.startedAt)));
  const thisWeek = points.filter((p) => p.startedAt >= weekStart);
  const monthStart = startOfMonth(today).getTime();
  const thisMonth = points.filter((p) => p.startedAt >= monthStart);
  const streak = currentWeekStreak(
    points.map((p) => p.startedAt),
    weekStartsOn,
    today,
  );
  const initials = weekdayInitials(weekStartsOn);

  return (
    <View style={styles.root}>
      <Card testID="week-activity">
        <View style={styles.header}>
          <Text variant="label">This week</Text>
          <Text variant="caption" tone="secondary" numeric>
            {thisWeek.length} workout{thisWeek.length === 1 ? '' : 's'} ·{' '}
            {formatVolume(
              thisWeek.reduce((n, p) => n + p.volumeKg, 0),
              unit,
            )}{' '}
            {unit}
          </Text>
        </View>
        <View style={styles.days}>
          {days.map((d, i) => {
            const done = byDay.has(dayKey(d));
            const isToday = dayKey(d) === dayKey(today);
            return (
              <View
                key={d}
                style={styles.day}
                accessible
                aria-label={`${format(d, 'EEEE')}: ${done ? 'trained' : 'no workout'}`}
              >
                <Text variant="caption" tone={isToday ? 'accent' : 'tertiary'}>
                  {initials[i]}
                </Text>
                <View
                  style={[styles.dot, done && styles.dotDone, isToday && !done && styles.dotToday]}
                />
              </View>
            );
          })}
        </View>
      </Card>
      <View style={styles.tiles}>
        <StatTile
          label="Week streak"
          value={String(streak)}
          unit={streak === 1 ? 'week' : 'weeks'}
          testID="stat-streak"
        />
        <StatTile
          label={format(today, 'MMMM')}
          value={String(thisMonth.length)}
          unit={thisMonth.length === 1 ? 'workout' : 'workouts'}
        />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  header: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    alignItems: 'baseline',
    marginBottom: spacing.md,
  },
  days: { flexDirection: 'row', justifyContent: 'space-between' },
  day: { alignItems: 'center', gap: spacing.xs, flex: 1 },
  dot: { width: 28, height: 28, borderRadius: 14, backgroundColor: colors.surface2 },
  dotDone: { backgroundColor: colors.accent },
  dotToday: { borderWidth: 1, borderColor: colors.accent },
  tiles: { flexDirection: 'row', gap: spacing.md },
});
