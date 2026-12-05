import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet } from 'react-native';

import { useSyncPending } from '@/data/queries/sync';
import { useAccount } from '@/features/boot/ServicesProvider';
import { Text, colors, radius, spacing } from '@/ui';
import { syncSummary } from './format';

/** Small header badge with the sync state; only shown while signed in. */
export function SyncBadge() {
  const state = useAccount((s) => s);
  const pending = useSyncPending(Boolean(state.configured && state.user)).data ?? 0;
  if (!state.configured || !state.user) return null;
  const summary = state.conflict
    ? { label: 'Sync paused', icon: 'pause-circle-outline' as const, tone: 'danger' as const }
    : syncSummary(state, pending, state.lastSyncAt, 0);
  const color =
    summary.tone === 'accent'
      ? colors.accent
      : summary.tone === 'danger'
        ? colors.danger
        : colors.textSecondary;
  return (
    <Pressable
      role="button"
      aria-label={`Sync: ${summary.label}. Open account settings`}
      onPress={() => router.push('/settings/account')}
      style={({ pressed }) => [styles.badge, pressed && styles.pressed]}
      hitSlop={8}
      testID="sync-badge"
    >
      <Ionicons name={summary.icon} size={16} color={color} />
      <Text variant="caption" style={{ color }}>
        {summary.label}
      </Text>
    </Pressable>
  );
}

const styles = StyleSheet.create({
  badge: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.xs,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
    borderRadius: radius.pill,
    backgroundColor: colors.surface,
  },
  pressed: { opacity: 0.7 },
});
