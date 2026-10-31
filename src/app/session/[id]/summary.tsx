import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { NOTE_CATEGORY_LABELS } from '@/core/domain/workout';
import { formatDurationLong } from '@/core/session/session';
import { formatVolume } from '@/core/units/units';
import { useUnitSystem } from '@/data/queries/profile';
import { useSessionSummary } from '@/data/queries/sessions';
import { formatDuration, formatSetLine } from '@/features/workout/format';
import {
  Button,
  Card,
  EmptyState,
  Screen,
  SectionHeader,
  StatTile,
  Tag,
  Text,
  colors,
  spacing,
} from '@/ui';

export default function SessionSummaryScreen() {
  const { id, fresh } = useLocalSearchParams<{ id: string; fresh?: string }>();
  const summary = useSessionSummary(id);
  const unit = useUnitSystem();
  const s = summary.data;

  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (summary.isLoading)
    return (
      <Screen title="" back={close}>
        {null}
      </Screen>
    );
  if (!s) {
    return (
      <Screen title="Workout" back={close}>
        <EmptyState icon="alert-circle-outline" title="Workout not found" />
      </Screen>
    );
  }

  return (
    <Screen
      title={fresh ? 'Workout complete' : s.name}
      back={close}
      edges={['top', 'bottom']}
      testID="workout-summary"
      footer={
        fresh ? (
          <View style={styles.footer}>
            <Button label="Done" size="lg" fullWidth onPress={close} testID="summary-done" />
          </View>
        ) : undefined
      }
    >
      {fresh ? (
        <View style={styles.hero}>
          <Ionicons name="trophy-outline" size={40} color={colors.accent} />
          <Text variant="heading" align="center">
            {s.name}
          </Text>
        </View>
      ) : null}
      <Text variant="bodySmall" tone="secondary" align={fresh ? 'center' : undefined}>
        {format(s.startedAt, 'EEEE d MMMM yyyy, HH:mm')}
        {s.endedAt ? `–${format(s.endedAt, 'HH:mm')}` : ''}
      </Text>

      <View style={styles.tiles}>
        <StatTile label="Duration" value={formatDurationLong(s.durationMs)} />
        <StatTile label="Volume" value={formatVolume(s.totals.volumeKg, unit)} unit={unit} />
      </View>
      <View style={styles.tiles}>
        <StatTile label="Sets" value={String(s.totals.sets)} />
        <StatTile label="Reps" value={String(s.totals.reps)} />
      </View>

      <SectionHeader title="Exercises" />
      {s.exercises.map((e) => {
        const t = s.exerciseTotals[e.id];
        const duration = e.startedAt && e.completedAt ? e.completedAt - e.startedAt : null;
        return (
          <Card key={e.id}>
            <View style={styles.exercise}>
              <View style={styles.row}>
                <Text variant="title" style={styles.flex}>
                  {e.name}
                </Text>
                {e.skipped ? <Tag label="Skipped" /> : null}
              </View>
              {e.sets.map((set, i) => (
                <Text
                  key={set.id}
                  variant="bodySmall"
                  numeric
                  tone={set.setType === 'warmup' ? 'tertiary' : 'primary'}
                >
                  {set.setType === 'warmup' ? 'W' : i + 1}. {formatSetLine(set, e.loadType, unit)}
                  {set.rir !== null ? `  · RIR ${set.rir}` : ''}
                  {set.rpe !== null ? `  · RPE ${set.rpe}` : ''}
                </Text>
              ))}
              {t && t.volumeKg > 0 ? (
                <Text variant="caption" tone="tertiary" numeric>
                  Volume {formatVolume(t.volumeKg, unit)} {unit}
                  {duration ? ` · ${formatDuration(Math.round(duration / 1000))}` : ''}
                </Text>
              ) : null}
              {e.notes.map((n) => (
                <Text key={n.id} variant="caption" tone="secondary">
                  {NOTE_CATEGORY_LABELS[n.category]}: {n.body}
                </Text>
              ))}
            </View>
          </Card>
        );
      })}

      {s.notes.length ? (
        <>
          <SectionHeader title="Notes" />
          {s.notes.map((n) => (
            <Card key={n.id}>
              <Text variant="caption" tone="secondary">
                {NOTE_CATEGORY_LABELS[n.category].toUpperCase()}
              </Text>
              <Text variant="bodySmall">{n.body}</Text>
            </Card>
          ))}
        </>
      ) : null}
      <Text variant="caption" tone="tertiary">
        Personal records and progress charts arrive in Phase 4.
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.md },
  exercise: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  footer: {
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
