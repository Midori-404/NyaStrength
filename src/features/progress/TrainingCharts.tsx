import { format } from 'date-fns';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { monthlyBuckets, weeklyBuckets, type DateRange } from '@/core/analytics/analytics';
import { sectionTitle, type ProgressSectionId } from '@/core/analytics/progressLayout';
import { formatDurationLong } from '@/core/session/session';
import { formatVolume, fromKg, type WeightUnit } from '@/core/units/units';
import type { SessionPoint } from '@/data/repositories/analyticsRepository';
import { ChartCard, ColumnChart, LineChart, StatTile, spacing } from '@/ui';

const day = (t: number) => format(t, 'd MMM');

export type TrainingData = {
  points: SessionPoint[];
  per: 'week' | 'month';
  buckets: { x: number; total: number; count: number }[];
  totalVolume: number;
  totalTime: number;
  avg: number;
};

/** Shared aggregation for the training sections. Weekly columns become monthly beyond ~1 year. */
export function useTrainingData(
  points: SessionPoint[],
  range: DateRange,
  weekStartsOn: 0 | 1 | 6,
): TrainingData {
  return useMemo(() => {
    const volumeItems = points.map((p) => ({ at: p.startedAt, value: p.volumeKg }));
    const weekly = weeklyBuckets(volumeItems, range, weekStartsOn);
    const monthly = weekly.length > 60;
    const buckets = monthly
      ? monthlyBuckets(volumeItems, range).map((b) => ({
          x: b.monthStart,
          total: b.total,
          count: b.count,
        }))
      : weekly.map((b) => ({ x: b.weekStart, total: b.total, count: b.count }));
    const totalVolume = points.reduce((n, p) => n + p.volumeKg, 0);
    const totalTime = points.reduce((n, p) => n + p.durationMs, 0);
    return {
      points,
      per: monthly ? 'month' : 'week',
      buckets,
      totalVolume,
      totalTime,
      avg: points.length ? totalTime / points.length : 0,
    };
  }, [points, range, weekStartsOn]);
}

/** One training section of the Progress tab (summary tiles or a chart). */
export function TrainingSection({
  id,
  data,
  unit,
}: {
  id: ProgressSectionId;
  data: TrainingData;
  unit: WeightUnit;
}) {
  const { points, per, buckets, totalVolume, totalTime, avg } = data;
  const vol = (kg: number) => `${formatVolume(kg, unit)} ${unit}`;
  const bucketLabel = (x: number) =>
    per === 'week' ? `Week of ${day(x)}` : format(x, 'MMMM yyyy');
  const few = points.length < 2;
  const title = sectionTitle(id, per);

  switch (id) {
    case 'summary':
      return (
        <View style={styles.summary} testID="section-summary">
          <View style={styles.tiles}>
            <StatTile label="Workouts" value={String(points.length)} testID="stat-workouts" />
            <StatTile label="Volume" value={formatVolume(totalVolume, unit)} unit={unit} />
          </View>
          <View style={styles.tiles}>
            <StatTile label="Training time" value={formatDurationLong(totalTime)} />
            <StatTile label="Avg. duration" value={formatDurationLong(avg)} />
          </View>
        </View>
      );
    case 'volumePerPeriod':
      return (
        <ChartCard
          title={title}
          headline={vol(totalVolume)}
          empty={points.length === 0}
          rows={buckets.map((b) => ({ label: bucketLabel(b.x), value: vol(b.total) }))}
          testID="chart-weekly-volume"
        >
          <ColumnChart
            title={title}
            data={buckets.map((b) => ({ x: b.x, y: fromKg(b.total, unit) }))}
            formatValue={(v) => `${Math.round(v).toLocaleString('en-US')} ${unit}`}
            formatX={bucketLabel}
          />
        </ChartCard>
      );
    case 'workoutsPerPeriod':
      return (
        <ChartCard
          title={title}
          headline={`${points.length} workout${points.length === 1 ? '' : 's'}`}
          empty={points.length === 0}
          rows={buckets.map((b) => ({ label: bucketLabel(b.x), value: String(b.count) }))}
          testID="chart-weekly-workouts"
        >
          <ColumnChart
            title={title}
            integer
            data={buckets.map((b) => ({ x: b.x, y: b.count }))}
            formatValue={(v) => `${v} workout${v === 1 ? '' : 's'}`}
            formatX={bucketLabel}
          />
        </ChartCard>
      );
    case 'volumePerWorkout':
      return (
        <ChartCard
          title={title}
          empty={few}
          rows={points.map((p) => ({ label: day(p.startedAt), value: vol(p.volumeKg) }))}
          testID="chart-workout-volume"
        >
          <LineChart
            title={title}
            data={points.map((p) => ({ x: p.startedAt, y: fromKg(p.volumeKg, unit) }))}
            formatValue={(v) => `${Math.round(v).toLocaleString('en-US')} ${unit}`}
            formatX={day}
            zeroBased
          />
        </ChartCard>
      );
    case 'repsPerWorkout':
      return (
        <ChartCard
          title={title}
          empty={few}
          rows={points.map((p) => ({ label: day(p.startedAt), value: `${p.reps} reps` }))}
          testID="chart-workout-reps"
        >
          <LineChart
            title={title}
            data={points.map((p) => ({ x: p.startedAt, y: p.reps }))}
            formatValue={(v) => `${Math.round(v)} reps`}
            formatX={day}
            zeroBased
          />
        </ChartCard>
      );
    case 'duration':
      return (
        <ChartCard
          title={title}
          headline={points.length ? `Avg. ${formatDurationLong(avg)}` : undefined}
          empty={few}
          rows={points.map((p) => ({
            label: day(p.startedAt),
            value: formatDurationLong(p.durationMs),
          }))}
          testID="chart-workout-duration"
        >
          <LineChart
            title="Workout duration in minutes"
            data={points.map((p) => ({ x: p.startedAt, y: p.durationMs / 60000 }))}
            formatValue={(v) => `${Math.round(v)} min`}
            formatX={day}
            zeroBased
          />
        </ChartCard>
      );
    default:
      return null;
  }
}

const styles = StyleSheet.create({
  summary: { gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.md },
});
