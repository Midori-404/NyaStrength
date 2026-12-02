import Constants from 'expo-constants';

import { router } from 'expo-router';

import { AccountCard } from '@/features/account/AccountCard';
import { DataCard } from '@/features/profile/DataCard';
import { DatabaseInfoCard } from '@/features/profile/DatabaseInfoCard';
import { TrainingSettings } from '@/features/profile/TrainingSettings';
import { UnitsSetting } from '@/features/profile/UnitsSetting';
import { Card, ListRow, Screen, SectionHeader, Text } from '@/ui';

export default function ProfileScreen() {
  return (
    <Screen title="Profile" testID="profile-screen">
      <SectionHeader title="Account & sync" />
      <AccountCard />
      <SectionHeader title="Units" />
      <UnitsSetting />
      <SectionHeader title="Training" />
      <TrainingSettings />
      <Card padded={false}>
        <ListRow
          title="Workout reminders"
          subtitle="A notification on your training days"
          onPress={() => router.push('/reminders')}
          testID="profile-reminders"
        />
        <ListRow
          title="Alarm sound & vibration"
          subtitle="Loud, persistent alerts like an alarm clock"
          onPress={() => router.push('/alarm')}
          divider={false}
          testID="profile-alarm"
        />
      </Card>
      <SectionHeader title="Body & records" />
      <Card padded={false}>
        <ListRow
          title="Body measurements"
          subtitle="Body weight, body fat, waist, arms and more"
          onPress={() => router.push('/body')}
          testID="profile-body"
        />
        <ListRow
          title="Records & badges"
          subtitle="Personal records and achievements"
          onPress={() => router.push('/records')}
          divider={false}
        />
      </Card>
      <SectionHeader title="Equipment" />
      <Card padded={false}>
        <ListRow
          title="Plates and bars"
          subtitle="Plates you own, bar weight, collars"
          onPress={() => router.push('/tools/plates')}
          divider={false}
        />
      </Card>
      <SectionHeader title="Export & backup" />
      <DataCard />
      <SectionHeader title="Data" />
      <DatabaseInfoCard />
      <Text variant="caption" tone="tertiary" align="center">
        NyaStrength {Constants.expoConfig?.version ?? ''}
      </Text>
    </Screen>
  );
}
