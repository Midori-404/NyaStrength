import Ionicons from '@expo/vector-icons/Ionicons';
import { router } from 'expo-router';
import { Pressable, StyleSheet, View } from 'react-native';

import { elapsedMs, formatElapsed } from '@/core/session/session';
import { formatCountdown, remainingMs } from '@/core/timer/restTimer';
import { useActiveSession } from '@/data/queries/sessions';
import { useRestTimer } from '@/features/boot/ServicesProvider';
import { useNow } from '@/lib/hooks/useNow';
import { Text, colors, spacing } from '@/ui';

/** Shown above the tab bar while a workout is open: one tap returns to it. */
export function ActiveWorkoutBar() {
  const session = useActiveSession().data;
  const timer = useRestTimer((s) => s.state);
  const now = useNow(1000, Boolean(session));
  if (!session) return null;
  const resting = timer.status !== 'idle';
  return (
    <Pressable
      role="button"
      aria-label={`Resume ${session.name}`}
      onPress={() => router.push('/session/active')}
      style={({ pressed }) => [styles.bar, pressed && styles.pressed]}
      testID="active-workout-bar"
    >
      <View style={styles.dot} />
      <View style={styles.texts}>
        <Text variant="label" numberOfLines={1}>
          {session.name}
        </Text>
        <Text variant="caption" tone="secondary" numeric>
          {session.status === 'paused' ? 'Paused · ' : ''}
          {formatElapsed(elapsedMs(session, now))}
          {resting ? ` · Rest ${formatCountdown(remainingMs(timer, now))}` : ''}
        </Text>
      </View>
      <Text variant="label" tone="accent">
        Resume
      </Text>
      <Ionicons name="chevron-up" size={18} color={colors.accent} />
    </Pressable>
  );
}

const styles = StyleSheet.create({
  bar: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface2,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
  pressed: { opacity: 0.85 },
  dot: { width: 8, height: 8, borderRadius: 4, backgroundColor: colors.accent },
  texts: { flex: 1 },
});
