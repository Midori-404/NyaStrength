import { format } from 'date-fns';
import { StyleSheet, View } from 'react-native';

import { E1RM_FORMULA_LABELS } from '@/core/e1rm/e1rm';
import { formatOptions, suggestNext } from '@/core/overload/overload';
import { defaultIncrement, displayWeight, formatVolume } from '@/core/units/units';
import type { ExerciseDetail } from '@/data/repositories/exerciseRepository';
import { useExerciseRecords, useExerciseStats } from '@/data/queries/history';
import { useExerciseHistory } from '@/data/queries/exercises';
import { useProfile } from '@/data/queries/profile';
import { RecordRow } from '@/features/records/RecordRow';
import { Card, RangeFilter, SectionHeader, StatTile, Text, spacing } from '@/ui';
import { ExerciseProgress } from './ExerciseProgress';
import { useRange } from './useRange';

/** Statistics, suggestion, progression charts and records for one exercise. */
export function ExerciseStatsSection({ exercise }: { exercise: ExerciseDetail }) {
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const stats = useExerciseStats(exercise.id);
  const records = useExerciseRecords(exercise.id);
  const history = useExerciseHistory(exercise.id);
  const { value, setValue, range } = useRange('all');
  const s = stats.data;
  if (!s || s.timesPerformed === 0) return null;

  const usesWeight =
    exercise.loadType === 'weight_reps' || exercise.loadType === 'weighted_bodyweight';
  const w = (kg: number) => `${displayWeight(kg, unit)} ${unit}`;
  const prefs = profile.data?.trainingPrefs;
  const suggestion =
    profile.data?.suggestionsEnabled && history.data
      ? suggestNext({
          recent: history.data.slice(0, 2).map((h) => ({
            performedAt: h.startedAt,
            sets: h.sets.map((x) => ({
              setType: x.setType,
              weightKg: x.weightKg,
              reps: x.reps,
              rir: x.rir,
            })),
          })),
          loadType: exercise.loadType,
          repsMin: prefs?.defaultRepRange.min ?? 8,
          repsMax: prefs?.defaultRepRange.max ?? 12,
          targetRir: prefs?.targetRir ?? null,
          step:
            profile.data.equipment.increments[exercise.equipment] ??
            defaultIncrement(unit, exercise.equipment),
          unit,
        })
      : null;

  return (
    <View style={styles.root}>
      <SectionHeader title="Statistics" />
      <View style={styles.tiles}>
        {usesWeight ? (
          <StatTile
            label="Best weight"
            value={s.bestWeight ? w(s.bestWeight.weightKg) : '–'}
            testID="stat-best-weight"
          />
        ) : null}
        <StatTile label="Best reps" value={s.bestReps ? String(s.bestReps.reps) : '–'} />
      </View>
      <View style={styles.tiles}>
        {usesWeight ? (
          <StatTile
            label="Est. 1RM"
            value={s.bestE1rm ? `${displayWeight(s.bestE1rm.value, unit, 1)}` : '–'}
            unit={unit}
          />
        ) : null}
        <StatTile label="Times done" value={String(s.timesPerformed)} />
      </View>
      <View style={styles.tiles}>
        {usesWeight ? (
          <StatTile label="Total volume" value={formatVolume(s.totalVolumeKg, unit)} unit={unit} />
        ) : null}
        <StatTile
          label="Last done"
          value={s.lastPerformedAt ? format(s.lastPerformedAt, 'd MMM') : '–'}
        />
      </View>
      {usesWeight ? (
        <Text variant="caption" tone="tertiary">
          Est. 1RM is an estimate ({E1RM_FORMULA_LABELS[profile.data?.e1rmFormula ?? 'epley'].name}:{' '}
          {E1RM_FORMULA_LABELS[profile.data?.e1rmFormula ?? 'epley'].formula}), using sets of 12
          reps or fewer.
        </Text>
      ) : null}

      {suggestion ? (
        <Card testID="exercise-suggestion">
          <Text variant="caption" tone="accent">
            NEXT TIME
          </Text>
          <Text variant="title" numeric>
            {formatOptions(suggestion, unit)}
          </Text>
          <Text variant="bodySmall" tone="secondary">
            {suggestion.reason}
          </Text>
        </Card>
      ) : null}

      <SectionHeader title="Progress" />
      <RangeFilter
        value={value}
        onChange={setValue}
        weekStartsOn={profile.data?.weekStartsOn ?? 1}
      />
      <ExerciseProgress exerciseId={exercise.id} range={range} unit={unit} />

      {records.data && records.data.length ? (
        <>
          <SectionHeader title={`Personal records (${records.data.length})`} />
          <Card>
            {records.data.slice(0, 15).map((r, i, a) => (
              <RecordRow
                key={r.id}
                record={r}
                unit={unit}
                showExercise={false}
                divider={i < a.length - 1}
              />
            ))}
          </Card>
        </>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.md },
});
