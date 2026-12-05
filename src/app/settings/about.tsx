import Constants from 'expo-constants';

import { DatabaseInfoCard } from '@/features/profile/DatabaseInfoCard';
import { Card, ListRow, Screen } from '@/ui';

/** Profile → About: version and what is stored where. */
export default function AboutScreen() {
  const build =
    Constants.expoConfig?.android?.versionCode ?? Constants.expoConfig?.ios?.buildNumber ?? null;
  return (
    <Screen title="About" back testID="settings-about">
      <Card padded={false}>
        <ListRow
          title="NyaStrength"
          value={`Version ${Constants.expoConfig?.version ?? '–'}${build ? ` (${build})` : ''}`}
          divider={false}
          testID="about-version"
        />
      </Card>
      <DatabaseInfoCard />
    </Screen>
  );
}
