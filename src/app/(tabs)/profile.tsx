import Constants from 'expo-constants';

import { DatabaseInfoCard } from '@/features/profile/DatabaseInfoCard';
import { UnitsSetting } from '@/features/profile/UnitsSetting';
import { Screen, SectionHeader, Text } from '@/ui';

export default function ProfileScreen() {
  return (
    <Screen title="Profile" testID="profile-screen">
      <SectionHeader title="Units" />
      <UnitsSetting />
      <SectionHeader title="Data" />
      <DatabaseInfoCard />
      <Text variant="caption" tone="tertiary" align="center">
        NyaStrength {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  );
}
