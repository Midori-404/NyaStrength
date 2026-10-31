import { EmptyState, Screen } from '@/ui';

export default function HistoryScreen() {
  return (
    <Screen title="History" testID="history-screen">
      <EmptyState
        icon="calendar-outline"
        title="No sessions recorded"
        message="The workout calendar and searchable history arrive in Phase 4."
      />
    </Screen>
  );
}
