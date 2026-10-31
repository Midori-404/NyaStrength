import { router } from 'expo-router';
import { useEffect, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useRecentRecords, useSessionPoints } from '@/data/queries/history';
import { useProfile } from '@/data/queries/profile';
import { useExerciseChoice } from '@/features/exercises/choiceStore';
import { ExerciseProgress } from '@/features/progress/ExerciseProgress';
import { TrainingCharts } from '@/features/progress/TrainingCharts';
import { useRange } from '@/features/progress/useRange';
import { RecordRow } from '@/features/records/RecordRow';
import { Button, Card, Chip, EmptyState, RangeFilter, Screen, SectionHeader, spacing } from '@/ui';

export default function ProgressScreen() {
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const weekStartsOn = profile.data?.weekStartsOn ?? 1;
  const { value, setValue, range } = useRange('90d');
  const points = useSessionPoints(range);
  const records = useRecentRecords(5);
  const [exercise, setExercise] = useState<{ id: string; name: string } | null>(null);

  // Default exercise: the one with the most recent personal record.
  const latest = records.data?.[0];
  const shown = exercise ?? (latest ? { id: latest.exerciseId, name: latest.exerciseName } : null);

  const awaitingChoice = useRef(false);
  const choiceSeq = useExerciseChoice((s) => s.seq);
  useEffect(() => {
    if (!awaitingChoice.current) return;
    awaitingChoice.current = false;
    const c = useExerciseChoice.getState().choice;
    if (c) setExercise(c); // eslint-disable-line react-hooks/set-state-in-effect -- reacting to an external store event
  }, [choiceSeq]);

  const nothingYet = points.isSuccess && points.data.length === 0 && value.key === 'all';

  return (
    <Screen title="Progress" testID="progress-screen">
      <RangeFilter value={value} onChange={setValue} weekStartsOn={weekStartsOn} />
      {nothingYet ? (
        <EmptyState
          icon="stats-chart-outline"
          title="No training data yet"
          message="Finish a workout and your progress appears here."
        />
      ) : (
        <TrainingCharts
          points={points.data ?? []}
          range={range}
          unit={unit}
          weekStartsOn={weekStartsOn}
        />
      )}

      <SectionHeader title="Exercise progress" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        <Chip
          label={shown ? shown.name : 'Choose an exercise'}
          selected={Boolean(shown)}
          onPress={() => {
            awaitingChoice.current = true;
            router.push({ pathname: '/exercises/pick', params: { target: 'filter' } });
          }}
          testID="progress-exercise"
        />
        {shown ? (
          <Chip label="Details" onPress={() => router.push(`/exercises/${shown.id}`)} />
        ) : null}
      </ScrollView>
      {shown ? <ExerciseProgress exerciseId={shown.id} range={range} unit={unit} /> : null}

      <SectionHeader
        title="Recent records"
        right={
          <Button
            label="All records"
            variant="ghost"
            onPress={() => router.push('/records')}
            testID="all-records"
          />
        }
      />
      {records.data && records.data.length ? (
        <Card>
          {records.data.map((r, i) => (
            <RecordRow
              key={r.id}
              record={r}
              unit={unit}
              divider={i < records.data!.length - 1}
              onPress={() => router.push(`/exercises/${r.exerciseId}`)}
            />
          ))}
        </Card>
      ) : (
        <View>
          <EmptyState
            icon="trophy-outline"
            title="No records yet"
            message="Beat a previous best and it shows up here."
          />
        </View>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({ row: { gap: spacing.sm } });
