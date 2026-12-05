import { AccountCard } from '@/features/account/AccountCard';
import { Screen } from '@/ui';

/** Profile → Account & sync. */
export default function AccountSettingsScreen() {
  return (
    <Screen title="Account & sync" back testID="settings-account">
      <AccountCard />
    </Screen>
  );
}
