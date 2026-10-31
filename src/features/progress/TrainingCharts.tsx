import { format } from 'date-fns';
import { useMemo } from 'react';
import { StyleSheet, View } from 'react-native';

import { monthlyBuckets, weeklyBuckets, type DateRange } from '@/core/analytics/analytics';
import { formatDurationLong } from '@/core/session/session';
import { formatVolume, fromKg, type WeightUnit } from '@/core/units/units';
import type { SessionPoint } from '@/data/repositories/analyticsRepository';
import { ChartCard, ColumnChart, LineChart, StatTile, spacing } from '@/ui';

const day = (t: number) => format(t, 'd MMM');

/** Overall training charts for a date range. Weekly columns become monthly beyond ~1 year. */
export function TrainingCharts({
  points,
  range,
  unit,
  weekStartsOn,
}: {
  points: SessionPoint[];
  range: DateRange;
  unit: WeightUnit;
  weekStartsOn: 0 | 1 | 6;
}) {
  const vol = (kg: number) => `${formatVolume(kg, unit)} ${unit}`;
  const buckets = useMemo(() => {
    const volumeItems = points.map((p) => ({ at: p.startedAt, value: p.volumeKg }));
    const weekly = weeklyBuckets(volumeItems, range, weekStartsOn);
    if (weekly.length <= 60) {
      return {
        label: 'week',
        items: weekly.map((b) => ({ x: b.weekStart, total: b.total, count: b.count })),
      };
    }
    return {
      label: 'month',
      items: monthlyBuckets(volumeItems, range).map((b) => ({
        x: b.monthStart,
        total: b.total,
        count: b.count,
      })),
    };
  }, [points, range, weekStartsOn]);

  const totalVolume = points.reduce((n, p) => n + p.volumeKg, 0);
  const totalTime = points.reduce((n, p) => n + p.durationMs, 0);
  const avg = points.length ? totalTime / points.length : 0;
  const per = buckets.label;
  const bucketLabel = (x: number) =>
    per === 'week' ? `Week of ${day(x)}` : format(x, 'MMMM yyyy');
  const few = points.length < 2;

  return (
    <View style={styles.root}>
      <View style={styles.tiles}>
        <StatTile label="Workouts" value={String(points.length)} testID="stat-workouts" />
        <StatTile label="Volume" value={formatVolume(totalVolume, unit)} unit={unit} />
      </View>
      <View style={styles.tiles}>
        <StatTile label="Training time" value={formatDurationLong(totalTime)} />
        <StatTile label="Avg. duration" value={formatDurationLong(avg)} />
      </View>

      <ChartCard
        title={`Volume per ${per}`}
        headline={vol(totalVolume)}
        empty={points.length === 0}
        rows={buckets.items.map((b) => ({ label: bucketLabel(b.x), value: vol(b.total) }))}
        testID="chart-weekly-volume"
      >
        <ColumnChart
          title={`Volume per ${per}`}
          data={buckets.items.map((b) => ({ x: b.x, y: fromKg(b.total, unit) }))}
          formatValue={(v) => `${Math.round(v).toLocaleString('en-US')} ${unit}`}
          formatX={bucketLabel}
        />
      </ChartCard>

      <ChartCard
        title={`Workouts per ${per}`}
        headline={`${points.length} workout${points.length === 1 ? '' : 's'}`}
        empty={points.length === 0}
        rows={buckets.items.map((b) => ({ label: bucketLabel(b.x), value: String(b.count) }))}
      >
        <ColumnChart
          title={`Workouts per ${per}`}
          integer
          data={buckets.items.map((b) => ({ x: b.x, y: b.count }))}
          formatValue={(v) => `${v} workout${v === 1 ? '' : 's'}`}
          formatX={bucketLabel}
        />
      </ChartCard>

      <ChartCard
        title="Volume per workout"
        empty={few}
        rows={points.map((p) => ({ label: day(p.startedAt), value: vol(p.volumeKg) }))}
      >
        <LineChart
          title="Volume per workout"
          data={points.map((p) => ({ x: p.startedAt, y: fromKg(p.volumeKg, unit) }))}
          formatValue={(v) => `${Math.round(v).toLocaleString('en-US')} ${unit}`}
          formatX={day}
          zeroBased
        />
      </ChartCard>

      <ChartCard
        title="Reps per workout"
        empty={few}
        rows={points.map((p) => ({ label: day(p.startedAt), value: `${p.reps} reps` }))}
      >
        <LineChart
          title="Reps per workout"
          data={points.map((p) => ({ x: p.startedAt, y: p.reps }))}
          formatValue={(v) => `${Math.round(v)} reps`}
          formatX={day}
          zeroBased
        />
      </ChartCard>

      <ChartCard
        title="Workout duration"
        headline={points.length ? `Avg. ${formatDurationLong(avg)}` : undefined}
        empty={few}
        rows={points.map((p) => ({
          label: day(p.startedAt),
          value: formatDurationLong(p.durationMs),
        }))}
      >
        <LineChart
          title="Workout duration in minutes"
          data={points.map((p) => ({ x: p.startedAt, y: p.durationMs / 60000 }))}
          formatValue={(v) => `${Math.round(v)} min`}
          formatX={day}
          zeroBased
        />
      </ChartCard>
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.md },
});
