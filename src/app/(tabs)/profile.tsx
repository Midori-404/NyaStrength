import Ionicons from '@expo/vector-icons/Ionicons';
import Constants from 'expo-constants';
import { router, type Href } from 'expo-router';

import { useAccount } from '@/features/boot/ServicesProvider';
import { useProfile } from '@/data/queries/profile';
import { E1RM_FORMULA_LABELS } from '@/core/e1rm/e1rm';
import { formatDuration } from '@/features/workout/format';
import { Card, ListRow, Screen, colors } from '@/ui';

const WEEK_START = { 0: 'Sunday', 1: 'Monday', 6: 'Saturday' } as const;

/** One row of the hub: icon, title, a summary of what is set, chevron. */
function HubRow(p: {
  icon: React.ComponentProps<typeof Ionicons>['name'];
  title: string;
  summary: string;
  to: Href;
  last?: boolean;
  testID: string;
}) {
  return (
    <ListRow
      left={<Ionicons name={p.icon} size={22} color={colors.textSecondary} />}
      title={p.title}
      subtitle={p.summary}
      onPress={() => router.push(p.to)}
      divider={!p.last}
      testID={p.testID}
    />
  );
}

/** Profile: a short hub. Every group of settings has its own page. */
export default function ProfileScreen() {
  const p = useProfile().data;
  const account = useAccount((s) => s);
  const accountSummary = !account.configured
    ? 'Works offline · cloud backup not set up'
    : !account.ready
      ? 'Checking…'
      : account.user
        ? account.conflict
          ? 'Needs your attention'
          : `Signed in · ${account.user.email ?? 'syncing'}`
        : 'Sign in to back up and sync';

  return (
    <Screen title="Profile" testID="profile-screen">
      <Card padded={false}>
        <HubRow
          icon="person-circle-outline"
          title="Account & sync"
          summary={accountSummary}
          to="/settings/account"
          last
          testID="profile-account"
        />
      </Card>
      <Card padded={false}>
        <HubRow
          icon="scale-outline"
          title="Units & formulas"
          summary={
            p
              ? `${p.unitSystem} · ${E1RM_FORMULA_LABELS[p.e1rmFormula].name} · week starts ${WEEK_START[p.weekStartsOn]}`
              : '…'
          }
          to="/settings/units"
          testID="profile-units"
        />
        <HubRow
          icon="barbell-outline"
          title="Workout"
          summary={
            p
              ? `Rest ${formatDuration(p.defaultRestSeconds)}${p.trainingPrefs.autoStartRestTimer ? ' · auto-start' : ''} · suggestions ${p.suggestionsEnabled ? 'on' : 'off'}`
              : '…'
          }
          to="/settings/workout"
          testID="profile-workout"
        />
        <HubRow
          icon="notifications-outline"
          title="Alerts"
          summary="Rest timer, reminders, alarm"
          to="/settings/alerts"
          testID="profile-alerts"
        />
        <HubRow
          icon="disc-outline"
          title="Equipment"
          summary="Plates, bars and collars"
          to="/tools/plates"
          last
          testID="profile-equipment"
        />
      </Card>
      <Card padded={false}>
        <HubRow
          icon="cloud-download-outline"
          title="Data & backup"
          summary="Export CSV · back up · restore"
          to="/settings/data"
          testID="profile-data"
        />
        <HubRow
          icon="information-circle-outline"
          title="About"
          summary={`Version ${Constants.expoConfig?.version ?? '–'} · stored on this device`}
          to="/settings/about"
          last
          testID="profile-about"
        />
      </Card>
    </Screen>
  );
}
