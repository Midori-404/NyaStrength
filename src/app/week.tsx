import { format, isSameYear } from 'date-fns';
import { useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dayKey } from '@/core/analytics/analytics';
import {
  changeLabel,
  groupWeekDays,
  parseWeekParam,
  shiftWeek,
  weekBounds,
  weekTotals,
} from '@/core/analytics/week';
import { MUSCLE_GROUP_LABELS } from '@/core/domain/enums';
import { formatDurationLong } from '@/core/session/session';
import { formatLargeNumber, formatVolume } from '@/core/units/units';
import { useHistoryBetween, useMuscleSets } from '@/data/queries/history';
import { useProfile } from '@/data/queries/profile';
import { HistoryRow } from '@/features/history/HistoryRow';
import { useToday } from '@/lib/hooks/useToday';
import {
  Card,
  EmptyState,
  IconButton,
  Screen,
  SectionHeader,
  StatTile,
  Tag,
  Text,
  colors,
  radius,
  spacing,
} from '@/ui';

function weekTitle(start: number, end: number, today: number) {
  const sameYear = isSameYear(start, end) && isSameYear(start, today);
  const from = format(start, sameYear ? 'd MMM' : 'd MMM yyyy');
  return `${from} – ${format(end, sameYear ? 'd MMM' : 'd MMM yyyy')}`;
}

/** Overview of one week: totals vs. last week, sets per muscle, and every day's workouts. */
export default function WeekOverviewScreen() {
  const params = useLocalSearchParams<{ start?: string }>();
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const weekStartsOn = profile.data?.weekStartsOn ?? 1;
  const today = useToday();
  const currentWeek = weekBounds(today, weekStartsOn).start;
  // Weeks are browsed in place; the param only chooses the first week shown.
  const [offset, setOffset] = useState(0);
  const initial = parseWeekParam(params.start, today, weekStartsOn);
  const start = shiftWeek(initial, offset, weekStartsOn);
  const { end } = weekBounds(start, weekStartsOn);
  const prevStart = shiftWeek(start, -1, weekStartsOn);

  const week = useHistoryBetween(start, end);
  const previous = useHistoryBetween(prevStart, start - 1);
  const muscles = useMuscleSets({ from: start, to: end });

  const workouts = week.data ?? [];
  const totals = weekTotals(workouts);
  const prevTotals = weekTotals(previous.data ?? []);
  const days = groupWeekDays(start, workouts);
  const isCurrent = start >= currentWeek;
  const maxSets = Math.max(1, ...(muscles.data ?? []).map((m) => m.sets));
  const volumeChange = previous.isSuccess
    ? changeLabel(totals.volumeKg, prevTotals.volumeKg)
    : null;

  return (
    <Screen title="Week overview" back testID="week-overview">
      <View style={styles.nav}>
        <IconButton
          icon="chevron-back"
          accessibilityLabel="Previous week"
          onPress={() => setOffset((o) => o - 1)}
          testID="week-prev"
        />
        <View style={styles.navTitle}>
          <Text variant="title" align="center" numeric testID="week-title">
            {weekTitle(start, end, today)}
          </Text>
          <Text variant="caption" tone="secondary" align="center">
            {isCurrent
              ? 'This week'
              : start === shiftWeek(currentWeek, -1, weekStartsOn)
                ? 'Last week'
                : `Week ${format(start, 'I')}`}
          </Text>
        </View>
        <IconButton
          icon="chevron-forward"
          accessibilityLabel="Next week"
          disabled={isCurrent}
          onPress={() => setOffset((o) => o + 1)}
          testID="week-next"
        />
      </View>

      <View style={styles.tiles}>
        <StatTile
          label="Workouts"
          value={String(totals.workouts)}
          unit={`on ${totals.activeDays} day${totals.activeDays === 1 ? '' : 's'}`}
          testID="week-workouts"
        />
        <StatTile label="Volume" value={formatVolume(totals.volumeKg, unit)} unit={unit} />
      </View>
      <View style={styles.tiles}>
        <StatTile label="Sets" value={formatLargeNumber(totals.sets)} />
        <StatTile label="Reps" value={formatLargeNumber(totals.reps)} />
      </View>
      <View style={styles.tiles}>
        <StatTile label="Training time" value={formatDurationLong(totals.durationMs)} />
        <StatTile label="Records" value={String(totals.records)} testID="week-records" />
      </View>
      {previous.isSuccess && prevTotals.workouts > 0 ? (
        <Text variant="caption" tone="secondary" testID="week-compare">
          Last week: {prevTotals.workouts} workout{prevTotals.workouts === 1 ? '' : 's'} ·{' '}
          {formatVolume(prevTotals.volumeKg, unit)} {unit}
          {volumeChange ? ` · volume ${volumeChange}` : ''}
        </Text>
      ) : null}

      {muscles.data && muscles.data.length ? (
        <View style={styles.section}>
          <SectionHeader title="Working sets per muscle" />
          <Card>
            <View style={styles.bars}>
              {muscles.data.map((m) => (
                <View
                  key={m.muscle}
                  style={styles.barRow}
                  accessible
                  aria-label={`${MUSCLE_GROUP_LABELS[m.muscle]}: ${m.sets} set${m.sets === 1 ? '' : 's'}`}
                  testID={`muscle-${m.muscle}`}
                >
                  <Text variant="bodySmall" style={styles.barLabel} numberOfLines={1}>
                    {MUSCLE_GROUP_LABELS[m.muscle]}
                  </Text>
                  <View style={styles.barTrack}>
                    <View style={[styles.bar, { width: `${(m.sets / maxSets) * 100}%` }]} />
                  </View>
                  <Text variant="bodySmall" numeric style={styles.barValue}>
                    {m.sets}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        </View>
      ) : null}

      <View style={styles.section}>
        <SectionHeader title="Days" />
        {week.isSuccess && workouts.length === 0 ? (
          <EmptyState
            icon="calendar-outline"
            title="No workouts this week"
            message={isCurrent ? 'Start a workout and it shows up here.' : undefined}
          />
        ) : null}
        <Card padded={false}>
          {days.map((d, i) => {
            const isToday = dayKey(d.date) === dayKey(today);
            const future = d.date > today;
            return (
              <View
                key={d.date}
                style={i < days.length - 1 ? styles.dayDivider : undefined}
                testID={`week-day-${i}`}
              >
                <View style={styles.dayHeader}>
                  <Text variant="label" tone={isToday ? 'accent' : 'primary'}>
                    {format(d.date, 'EEEE d MMM')}
                  </Text>
                  {isToday ? <Tag label="Today" tone="accent" /> : null}
                  <View style={styles.flex} />
                  <Text variant="caption" tone="tertiary">
                    {d.workouts.length
                      ? `${d.workouts.length} workout${d.workouts.length === 1 ? '' : 's'}`
                      : future
                        ? ''
                        : 'Rest day'}
                  </Text>
                </View>
                {d.workouts.map((w) => (
                  <HistoryRow key={w.id} item={w} unit={unit} />
                ))}
              </View>
            );
          })}
        </Card>
      </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  nav: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  navTitle: { flex: 1, gap: 2 },
  tiles: { flexDirection: 'row', gap: spacing.md },
  section: { gap: spacing.md },
  bars: { gap: spacing.sm },
  barRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  barLabel: { width: 92 },
  barTrack: {
    flex: 1,
    height: 10,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    overflow: 'hidden',
  },
  bar: { height: '100%', borderRadius: radius.sm, backgroundColor: colors.accent },
  barValue: { width: 28, textAlign: 'right' },
  dayHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.sm,
  },
  dayDivider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  flex: { flex: 1 },
});
