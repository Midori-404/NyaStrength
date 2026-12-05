import { router } from 'expo-router';

import { RestAlertSettings } from '@/features/profile/TrainingSettings';
import { Card, ListRow, Screen, SectionHeader } from '@/ui';

/** Profile → Alerts: the end of a rest, reminders and the alarm. */
export default function AlertSettingsScreen() {
  return (
    <Screen title="Alerts" back testID="settings-alerts">
      <SectionHeader title="When a rest ends" />
      <RestAlertSettings />
      <SectionHeader title="More" />
      <Card padded={false}>
        <ListRow
          title="Workout reminders"
          subtitle="On your training days"
          onPress={() => router.push('/reminders')}
          testID="profile-reminders"
        />
        <ListRow
          title="Alarm sound & vibration"
          subtitle="Ring like an alarm clock"
          onPress={() => router.push('/alarm')}
          divider={false}
          testID="profile-alarm"
        />
      </Card>
    </Screen>
  );
}
