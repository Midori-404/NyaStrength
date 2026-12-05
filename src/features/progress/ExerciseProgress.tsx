import { format } from 'date-fns';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import type { DateRange } from '@/core/analytics/analytics';
import { displayWeight, formatVolume, fromKg, type WeightUnit } from '@/core/units/units';
import { useExercise } from '@/data/queries/exercises';
import { useExerciseSeries } from '@/data/queries/history';
import { ChartCard, LineChart, SegmentedControl, spacing } from '@/ui';

const day = (t: number) => format(t, 'd MMM yyyy');

type Metric = 'heaviest' | 'e1rm' | 'volume';

/**
 * One exercise's progress over a range: a single chart with a switch between heaviest set,
 * estimated 1RM and volume (reps for bodyweight exercises, which only have that one).
 */
export function ExerciseProgress({
  exerciseId,
  range,
  unit,
}: {
  exerciseId: string;
  range: DateRange;
  unit: WeightUnit;
}) {
  const exercise = useExercise(exerciseId);
  const loadType = exercise.data?.loadType;
  const usesWeight = loadType === 'weight_reps' || loadType === 'weighted_bodyweight';
  const [chosen, setMetric] = useState<Metric>('heaviest');
  const metric: Metric = usesWeight ? chosen : 'volume';
  const series = useExerciseSeries(exerciseId, range);
  const points = series.data ?? [];
  const weighted = points.filter((p) => p.topWeightKg !== null && p.topWeightKg > 0);
  const withE1rm = points.filter((p) => p.bestE1rm !== null);
  const w = (kg: number) => `${displayWeight(kg, unit)} ${unit}`;
  const last = <T,>(a: T[]) => a[a.length - 1];

  return (
    <View style={styles.root}>
      {usesWeight ? (
        <SegmentedControl
          accessibilityLabel="Chart"
          segments={[
            { value: 'heaviest', label: 'Heaviest' },
            { value: 'e1rm', label: 'Est. 1RM' },
            { value: 'volume', label: 'Volume' },
          ]}
          value={metric}
          onChange={setMetric}
          testID="exercise-metric"
        />
      ) : null}
      {metric === 'heaviest' ? (
        <ChartCard
          title="Heaviest set"
          headline={
            last(weighted)
              ? `${w(last(weighted)!.topWeightKg!)} × ${last(weighted)!.topWeightReps}`
              : undefined
          }
          empty={weighted.length < 2}
          emptyMessage="Log this exercise at least twice in this period to see a trend."
          rows={weighted.map((p) => ({
            label: day(p.performedAt),
            value: `${w(p.topWeightKg!)} × ${p.topWeightReps}`,
          }))}
          testID="chart-exercise-weight"
        >
          <LineChart
            title="Heaviest set per workout"
            data={weighted.map((p) => ({ x: p.performedAt, y: fromKg(p.topWeightKg!, unit) }))}
            formatValue={(v) => `${Math.round(v * 100) / 100} ${unit}`}
            formatX={day}
          />
        </ChartCard>
      ) : metric === 'e1rm' ? (
        <ChartCard
          title="Estimated 1RM"
          headline={
            last(withE1rm)
              ? `${displayWeight(last(withE1rm)!.bestE1rm!, unit, 1)} ${unit} (est.)`
              : undefined
          }
          empty={withE1rm.length < 2}
          emptyMessage="Needs at least two workouts with sets of 12 reps or fewer."
          rows={withE1rm.map((p) => ({
            label: day(p.performedAt),
            value: `${displayWeight(p.bestE1rm!, unit, 1)} ${unit}`,
          }))}
          testID="chart-exercise-e1rm"
        >
          <LineChart
            title="Estimated one-rep max"
            data={withE1rm.map((p) => ({ x: p.performedAt, y: fromKg(p.bestE1rm!, unit) }))}
            formatValue={(v) => `${Math.round(v * 10) / 10} ${unit} (est.)`}
            formatX={day}
          />
        </ChartCard>
      ) : (
        <ChartCard
          title={usesWeight ? 'Volume per workout' : 'Reps per workout'}
          empty={points.length < 2}
          emptyMessage="Log this exercise at least twice in this period to see a trend."
          rows={points.map((p) => ({
            label: day(p.performedAt),
            value: usesWeight ? `${formatVolume(p.volumeKg, unit)} ${unit}` : `${p.reps} reps`,
          }))}
          testID="chart-exercise-volume"
        >
          <LineChart
            title={usesWeight ? 'Exercise volume per workout' : 'Reps per workout'}
            data={points.map((p) => ({
              x: p.performedAt,
              y: usesWeight ? fromKg(p.volumeKg, unit) : p.reps,
            }))}
            formatValue={(v) =>
              usesWeight
                ? `${Math.round(v).toLocaleString('en-US')} ${unit}`
                : `${Math.round(v)} reps`
            }
            formatX={day}
            zeroBased
          />
        </ChartCard>
      )}
    </View>
  );
}

const styles = StyleSheet.create({ root: { gap: spacing.md } });
