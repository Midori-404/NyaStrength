import { DataCard } from '@/features/profile/DataCard';
import { Screen } from '@/ui';

/** Profile → Data & backup. */
export default function DataSettingsScreen() {
  return (
    <Screen title="Data & backup" back testID="settings-data">
      <DataCard />
    </Screen>
  );
}
