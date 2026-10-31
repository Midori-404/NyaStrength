import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useSyncMeta, useSyncPending } from '@/data/queries/sync';
import { useAccount, useServices } from '@/features/boot/ServicesProvider';
import { useToday } from '@/lib/hooks/useToday';
import { Button, Card, ListRow, Text, spacing } from '@/ui';
import { askConflict, askDeleteAccount, askSignOut } from './accountDialogs';
import { syncSummary } from './format';

/** Profile → Account & sync. */
export function AccountCard() {
  const { account } = useServices();
  const state = useAccount((s) => s);
  const pending = useSyncPending(Boolean(state.configured && state.user)).data ?? 0;
  const meta = useSyncMeta().data;
  // Re-render "x minutes ago" when the state changes; useToday keeps render pure.
  const now = Math.max(useToday(), state.lastSyncAt ?? 0);

  if (!state.configured) {
    return (
      <Card testID="account-card">
        <Text variant="label">Cloud backup is not set up in this build</Text>
        <Text variant="bodySmall" tone="secondary">
          Everything works offline and stays on this device. To back up and sync between devices,
          connect a Supabase project (see DEVELOPMENT.md).
        </Text>
      </Card>
    );
  }
  if (!state.ready) {
    return (
      <Card testID="account-card">
        <Text tone="secondary">Checking your account…</Text>
      </Card>
    );
  }
  if (!state.user) {
    return (
      <Card testID="account-card">
        <View style={styles.texts}>
          <Text variant="label">Back up and sync your training</Text>
          <Text variant="bodySmall" tone="secondary">
            An account is optional. Sign in to back up your workouts and use them on your other
            devices. The workouts already on this device are added to your account.
          </Text>
        </View>
        <Button
          label="Sign in or create account"
          onPress={() => router.push('/account/sign-in')}
          fullWidth
          testID="account-sign-in"
        />
      </Card>
    );
  }
  if (state.conflict) {
    return (
      <Card testID="account-card">
        <View style={styles.texts}>
          <Text variant="label">Signed in as {state.user.email}</Text>
          <Text variant="bodySmall" tone="danger">
            This device holds another account&apos;s data, so sync is paused until you choose what
            to do with it.
          </Text>
        </View>
        <Button
          label="Choose"
          onPress={() => askConflict(account)}
          fullWidth
          testID="account-resolve"
        />
      </Card>
    );
  }

  const summary = syncSummary(state, pending, state.lastSyncAt ?? meta?.lastSyncAt ?? null, now);
  return (
    <Card padded={false} testID="account-card">
      <View style={styles.header}>
        <Text variant="label" numberOfLines={1}>
          {state.user.email}
        </Text>
        <Text variant="bodySmall" tone={summary.tone} testID="sync-status">
          {summary.label}
        </Text>
        {summary.detail ? (
          <Text variant="caption" tone="tertiary">
            {summary.detail}
          </Text>
        ) : null}
        <Button
          label="Sync now"
          variant="secondary"
          disabled={state.status === 'syncing'}
          onPress={() => void account.requestSync('manual')}
          testID="sync-now"
        />
      </View>
      <ListRow title="Change password" onPress={() => router.push('/account/reset-password')} />
      <ListRow title="Sign out" onPress={() => askSignOut(account)} testID="account-sign-out" />
      <ListRow
        title="Delete account"
        subtitle="Permanently delete your account and cloud data"
        onPress={() => void askDeleteAccount(account)}
        divider={false}
        testID="account-delete"
      />
    </Card>
  );
}

const styles = StyleSheet.create({
  texts: { gap: spacing.xs, marginBottom: spacing.md },
  header: { padding: spacing.lg, gap: spacing.xs },
});
