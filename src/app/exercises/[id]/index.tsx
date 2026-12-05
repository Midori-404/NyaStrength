import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { Image } from 'expo-image';
import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { EQUIPMENT_LABELS, MUSCLE_GROUP_LABELS } from '@/core/domain/enums';
import { useExercise, useExerciseHistory, useExerciseMutations } from '@/data/queries/exercises';
import { useUnitSystem } from '@/data/queries/profile';
import { exerciseImageUrl } from '@/features/exercises/images';
import {
  ExerciseRecordsList,
  ExerciseStatsSection,
} from '@/features/progress/ExerciseStatsSection';
import { formatSetLine } from '@/features/workout/format';
import {
  Button,
  Card,
  EmptyState,
  ErrorState,
  IconButton,
  Screen,
  SectionHeader,
  SegmentedControl,
  Tag,
  Text,
  colors,
  dialogs,
  radius,
  spacing,
  toast,
} from '@/ui';

function ExerciseImage({ imageKey }: { imageKey: string }) {
  const [failed, setFailed] = useState(false);
  if (failed) {
    return (
      <View style={[styles.image, styles.imageFallback]}>
        <Ionicons name="image-outline" size={28} color={colors.textTertiary} />
        <Text variant="caption" tone="tertiary">
          Image unavailable offline until viewed once online
        </Text>
      </View>
    );
  }
  return (
    <Image
      source={{ uri: exerciseImageUrl(imageKey) }}
      style={styles.image}
      contentFit="cover"
      cachePolicy="disk"
      transition={150}
      accessibilityLabel="Exercise illustration"
      onError={() => setFailed(true)}
    />
  );
}

export default function ExerciseDetailScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = useExercise(id);
  const history = useExerciseHistory(id);
  const unit = useUnitSystem();
  const { setFavorite, remove, unarchive } = useExerciseMutations();
  const e = exercise.data;
  const [tab, setTab] = useState<'overview' | 'history' | 'records'>('overview');

  if (exercise.isError)
    return (
      <Screen title="" back>
        <ErrorState
          title="Couldn't load this exercise"
          error={exercise.error}
          onRetry={() => void exercise.refetch()}
        />
      </Screen>
    );
  if (exercise.isLoading)
    return (
      <Screen title="" back>
        {null}
      </Screen>
    );
  if (!e) {
    return (
      <Screen title="Exercise" back>
        <EmptyState icon="alert-circle-outline" title="Exercise not found" />
      </Screen>
    );
  }

  const confirmRemove = async () => {
    const ok = await dialogs.confirm({
      title: `Remove ${e.name}?`,
      message:
        'If it is used in a routine or workout it will be archived: hidden from the library, with your history kept.',
      confirmLabel: 'Remove',
      destructive: true,
    });
    if (!ok) return;
    try {
      const outcome = await remove.mutateAsync(e.id);
      toast.show(outcome === 'archived' ? 'Exercise archived' : 'Exercise deleted');
      if (outcome === 'deleted') router.back();
    } catch (error) {
      toast.error(error);
    }
  };

  return (
    <Screen
      title={e.name}
      back
      headerRight={
        <IconButton
          icon={e.isFavorite ? 'star' : 'star-outline'}
          tone={e.isFavorite ? 'accent' : 'default'}
          accessibilityLabel={e.isFavorite ? 'Remove from favourites' : 'Add to favourites'}
          onPress={() =>
            setFavorite.mutate(
              { id: e.id, favorite: !e.isFavorite },
              { onError: (err) => toast.error(err) },
            )
          }
        />
      }
      testID="exercise-detail"
    >
      {e.imageKey ? <ExerciseImage imageKey={e.imageKey} /> : null}

      <View style={styles.tags}>
        <Tag label={MUSCLE_GROUP_LABELS[e.primaryMuscle]} tone="accent" />
        <Tag label={EQUIPMENT_LABELS[e.equipment]} />
        {e.isUnilateral ? <Tag label="One side at a time" /> : null}
        {!e.isBuiltin ? <Tag label="Custom" /> : null}
      </View>
      {e.secondaryMuscles.length ? (
        <Text variant="bodySmall" tone="secondary">
          Also works: {e.secondaryMuscles.map((m) => MUSCLE_GROUP_LABELS[m]).join(', ')}
        </Text>
      ) : null}

      <SegmentedControl
        accessibilityLabel="Exercise section"
        segments={[
          { value: 'overview', label: 'Overview' },
          { value: 'history', label: 'History' },
          { value: 'records', label: 'Records' },
        ]}
        value={tab}
        onChange={setTab}
        testID="exercise-tab"
      />

      {e.archived ? (
        <Card>
          <View style={styles.archived}>
            <Text style={styles.flex}>Archived — hidden from the library.</Text>
            <Button
              label="Restore"
              variant="secondary"
              onPress={() => unarchive.mutate(e.id, { onError: (err) => toast.error(err) })}
            />
          </View>
        </Card>
      ) : null}

      {tab === 'overview' ? <ExerciseStatsSection exercise={e} /> : null}
      {tab === 'records' ? <ExerciseRecordsList exerciseId={e.id} /> : null}

      {tab === 'overview' && e.instructions.length ? (
        <>
          <SectionHeader title="Instructions" />
          <Card>
            <View style={styles.steps}>
              {e.instructions.map((step, i) => (
                <View key={i} style={styles.step}>
                  <Text variant="label" tone="accent" numeric>
                    {i + 1}
                  </Text>
                  <Text variant="bodySmall" style={styles.flex}>
                    {step}
                  </Text>
                </View>
              ))}
            </View>
          </Card>
        </>
      ) : null}

      {tab !== 'history' ? null : history.data && history.data.length > 0 ? (
        <Card padded={false}>
          {history.data.map((h, i) => (
            <View key={h.sessionId} style={[styles.historyRow, i > 0 && styles.divider]}>
              <Text variant="label">
                {format(h.startedAt, 'EEE d MMM yyyy')} · {h.sessionName}
              </Text>
              <Text variant="bodySmall" tone="secondary" numeric>
                {h.sets
                  .map(
                    (s) =>
                      `${s.setType === 'warmup' ? 'W ' : ''}${formatSetLine(s, e.loadType, unit)}`,
                  )
                  .join('   ')}
              </Text>
            </View>
          ))}
        </Card>
      ) : (
        <Text variant="bodySmall" tone="tertiary">
          Not performed yet. Statistics, charts and records appear after your first workout with it.
        </Text>
      )}

      {tab === 'overview' && !e.isBuiltin ? (
        <View style={styles.actions}>
          <Button
            label="Edit exercise"
            variant="secondary"
            onPress={() => router.push(`/exercises/${e.id}/edit`)}
            fullWidth
          />
          <Button label="Remove exercise" variant="danger" onPress={confirmRemove} fullWidth />
        </View>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  image: {
    width: '100%',
    aspectRatio: 16 / 9,
    borderRadius: radius.md,
    backgroundColor: colors.surface,
  },
  imageFallback: {
    alignItems: 'center',
    justifyContent: 'center',
    gap: spacing.sm,
    padding: spacing.lg,
  },
  tags: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  steps: { gap: spacing.md },
  step: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
  archived: { flexDirection: 'row', alignItems: 'center', gap: spacing.md },
  historyRow: { padding: spacing.lg, gap: spacing.xs },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  actions: { gap: spacing.sm },
});
