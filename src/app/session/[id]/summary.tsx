import Ionicons from '@expo/vector-icons/Ionicons';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useUnitSystem } from '@/data/queries/profile';
import { useSessionSummary } from '@/data/queries/sessions';
import { WorkoutView } from '@/features/history/WorkoutView';
import { Button, EmptyState, ErrorState, Screen, Text, colors, spacing } from '@/ui';

/** Shown right after finishing a workout. Past workouts open in History instead. */
export default function SessionSummaryScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const summary = useSessionSummary(id);
  const unit = useUnitSystem();
  const s = summary.data;
  const close = () => (router.canGoBack() ? router.back() : router.replace('/'));

  if (summary.isError)
    return (
      <Screen title="" back={close}>
        <ErrorState
          title="Couldn't load this workout"
          error={summary.error}
          onRetry={() => void summary.refetch()}
        />
      </Screen>
    );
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
  const prs = s.records.length;
  return (
    <Screen
      title="Workout complete"
      back={close}
      edges={['top', 'bottom']}
      testID="workout-summary"
      footer={
        <View style={styles.footer}>
          <Button label="Done" size="lg" fullWidth onPress={close} testID="summary-done" />
        </View>
      }
    >
      <View style={styles.hero}>
        <Ionicons name="trophy-outline" size={40} color={prs ? colors.prGold : colors.accent} />
        <Text variant="heading" align="center">
          {s.name}
        </Text>
        {prs ? (
          <Text variant="label" tone="gold" align="center" testID="summary-pr-count">
            {prs} new personal record{prs === 1 ? '' : 's'}
          </Text>
        ) : null}
      </View>
      <WorkoutView summary={s} unit={unit} />
    </Screen>
  );
}

const styles = StyleSheet.create({
  hero: { alignItems: 'center', gap: spacing.sm, paddingTop: spacing.md },
  footer: {
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
