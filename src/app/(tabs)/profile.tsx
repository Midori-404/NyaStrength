import Constants from 'expo-constants';

import { router } from 'expo-router';

import { DatabaseInfoCard } from '@/features/profile/DatabaseInfoCard';
import { TrainingSettings } from '@/features/profile/TrainingSettings';
import { UnitsSetting } from '@/features/profile/UnitsSetting';
import { Card, ListRow, Screen, SectionHeader, Text } from '@/ui';

export default function ProfileScreen() {
  return (
    <Screen title="Profile" testID="profile-screen">
      <SectionHeader title="Units" />
      <UnitsSetting />
      <SectionHeader title="Training" />
      <TrainingSettings />
      <SectionHeader title="Equipment" />
      <Card padded={false}>
        <ListRow
          title="Plates and bars"
          subtitle="Plates you own, bar weight, collars"
          onPress={() => router.push('/tools/plates')}
          divider={false}
        />
      </Card>
      <SectionHeader title="Data" />
      <DatabaseInfoCard />
      <Text variant="caption" tone="tertiary" align="center">
        NyaStrength {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  );
}
