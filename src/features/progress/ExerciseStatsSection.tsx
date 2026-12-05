import { format } from 'date-fns';
import { StyleSheet, View } from 'react-native';

import { formatOptions, suggestNext } from '@/core/overload/overload';
import { defaultIncrement, displayWeight } from '@/core/units/units';
import type { ExerciseDetail } from '@/data/repositories/exerciseRepository';
import { useExerciseRecords, useExerciseStats } from '@/data/queries/history';
import { useExerciseHistory } from '@/data/queries/exercises';
import { useProfile, useUnitSystem } from '@/data/queries/profile';
import { RecordRow } from '@/features/records/RecordRow';
import {
  Card,
  RangeFilter,
  SectionHeader,
  ShowMoreButton,
  StatTile,
  Text,
  spacing,
  useShowMore,
} from '@/ui';
import { ExerciseProgress } from './ExerciseProgress';
import { useRange } from './useRange';

/** Statistics, suggestion, progression charts and records for one exercise. */
export function ExerciseStatsSection({ exercise }: { exercise: ExerciseDetail }) {
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const stats = useExerciseStats(exercise.id);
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
      <View style={styles.tiles}>
        {usesWeight ? (
          <StatTile
            label="Best weight"
            value={s.bestWeight ? w(s.bestWeight.weightKg) : '–'}
            testID="stat-best-weight"
          />
        ) : (
          <StatTile label="Best reps" value={s.bestReps ? String(s.bestReps.reps) : '–'} />
        )}
        {usesWeight ? (
          <StatTile
            label="Est. 1RM"
            value={s.bestE1rm ? `${displayWeight(s.bestE1rm.value, unit, 1)}` : '–'}
            unit={unit}
          />
        ) : (
          <StatTile label="Times done" value={String(s.timesPerformed)} />
        )}
      </View>
      <View style={styles.tiles}>
        {usesWeight ? <StatTile label="Times done" value={String(s.timesPerformed)} /> : null}
        <StatTile
          label="Last done"
          value={s.lastPerformedAt ? format(s.lastPerformedAt, 'd MMM') : '–'}
        />
      </View>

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
    </View>
  );
}

/** Every record of one exercise, newest first (exercise detail → Records). */
export function ExerciseRecordsList({ exerciseId }: { exerciseId: string }) {
  const unit = useUnitSystem();
  const records = useExerciseRecords(exerciseId);
  const page = useShowMore(records.data ?? [], 20);
  if (!records.data) return null;
  if (records.data.length === 0) {
    return (
      <Text variant="bodySmall" tone="tertiary">
        No records yet. Your first workout with it sets the baseline; beat it to set a record.
      </Text>
    );
  }
  return (
    <>
      <Card testID="exercise-records">
        {page.visible.map((r, i) => (
          <RecordRow
            key={r.id}
            record={r}
            unit={unit}
            showExercise={false}
            divider={i < page.visible.length - 1}
          />
        ))}
      </Card>
      <ShowMoreButton {...page} onPress={page.showMore} />
    </>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.md },
});
