import { router } from 'expo-router';
import { Fragment, useEffect, useRef, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  DEFAULT_PROGRESS_LAYOUT,
  TRAINING_SECTIONS,
  visibleSections,
  type ProgressSectionId,
} from '@/core/analytics/progressLayout';
import { useRecentRecords, useSessionPoints } from '@/data/queries/history';
import { useProgressLayout, useSaveProgressLayout } from '@/data/queries/preferences';
import { useProfile } from '@/data/queries/profile';
import { useExerciseChoice } from '@/features/exercises/choiceStore';
import { CustomizeProgressSheet } from '@/features/progress/CustomizeProgressSheet';
import { ExerciseProgress } from '@/features/progress/ExerciseProgress';
import { TrainingSection, useTrainingData } from '@/features/progress/TrainingCharts';
import { useRange } from '@/features/progress/useRange';
import { RecordRow } from '@/features/records/RecordRow';
import {
  Button,
  Card,
  Chip,
  EmptyState,
  IconButton,
  RangeFilter,
  Screen,
  SectionHeader,
  spacing,
  toast,
} from '@/ui';

export default function ProgressScreen() {
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const weekStartsOn = profile.data?.weekStartsOn ?? 1;
  const { value, setValue, range } = useRange('90d');
  const points = useSessionPoints(range);
  const records = useRecentRecords(5);
  const layout = useProgressLayout();
  const saveLayout = useSaveProgressLayout();
  const [customizing, setCustomizing] = useState(false);
  const [exercise, setExercise] = useState<{ id: string; name: string } | null>(null);
  const training = useTrainingData(points.data ?? [], range, weekStartsOn);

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
  const sections = visibleSections(layout.data ?? DEFAULT_PROGRESS_LAYOUT);
  const hiddenCount = (layout.data ?? DEFAULT_PROGRESS_LAYOUT).length - sections.length;
  const firstTraining = sections.find((id) => TRAINING_SECTIONS.includes(id));

  const renderSection = (id: ProgressSectionId): ReactNode => {
    if (TRAINING_SECTIONS.includes(id)) {
      // With no data at all, one empty state replaces every training section.
      if (nothingYet) {
        return id === firstTraining ? (
          <EmptyState
            icon="stats-chart-outline"
            title="No training data yet"
            message="Finish a workout and your progress appears here."
          />
        ) : null;
      }
      return <TrainingSection id={id} data={training} unit={unit} />;
    }
    if (id === 'exercise') {
      return (
        <View style={styles.section} testID="section-exercise">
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
        </View>
      );
    }
    // records
    return (
      <View style={styles.section} testID="section-records">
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
          <EmptyState
            icon="trophy-outline"
            title="No records yet"
            message="Beat a previous best and it shows up here."
          />
        )}
      </View>
    );
  };

  return (
    <Screen
      title="Progress"
      testID="progress-screen"
      headerRight={
        <View style={styles.headerActions}>
          <IconButton
            icon="body-outline"
            accessibilityLabel="Body measurements"
            onPress={() => router.push('/body')}
            testID="progress-body"
          />
          <IconButton
            icon="trophy-outline"
            accessibilityLabel="Records and badges"
            onPress={() => router.push('/records')}
            testID="progress-records"
          />
          <IconButton
            icon="options-outline"
            accessibilityLabel="Customize Progress"
            onPress={() => setCustomizing(true)}
            testID="progress-customize"
          />
        </View>
      }
    >
      <RangeFilter value={value} onChange={setValue} weekStartsOn={weekStartsOn} />
      {layout.isSuccess && sections.length === 0 ? (
        <EmptyState
          icon="eye-off-outline"
          title="Everything is hidden"
          message="Choose what you want to see on this screen."
          action={<Button label="Customize" onPress={() => setCustomizing(true)} />}
        />
      ) : (
        sections.map((id) => <Fragment key={id}>{renderSection(id)}</Fragment>)
      )}
      {hiddenCount > 0 && sections.length > 0 ? (
        <Button
          label={`${hiddenCount} more chart${hiddenCount === 1 ? '' : 's'} hidden · Customize`}
          variant="ghost"
          onPress={() => setCustomizing(true)}
          testID="progress-hidden-hint"
        />
      ) : null}
      <CustomizeProgressSheet
        visible={customizing}
        layout={layout.data ?? DEFAULT_PROGRESS_LAYOUT}
        onChange={(next) => saveLayout.mutate(next, { onError: (e) => toast.error(e) })}
        onClose={() => setCustomizing(false)}
      />
    </Screen>
  );
}

const styles = StyleSheet.create({
  row: { gap: spacing.sm },
  headerActions: { flexDirection: 'row' },
  section: { gap: spacing.md },
});
