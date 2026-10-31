import { EmptyState, Screen } from '@/ui';

export default function ProgressScreen() {
  return (
    <Screen title="Progress" testID="progress-screen">
      <EmptyState
        icon="stats-chart-outline"
        title="No training data yet"
        message="Charts for volume, estimated 1RM, frequency and personal records arrive in Phase 4."
      />
    </Screen>
  );
}
