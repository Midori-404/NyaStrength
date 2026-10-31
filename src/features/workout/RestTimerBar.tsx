import Ionicons from '@expo/vector-icons/Ionicons';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  REST_PRESETS_SECONDS,
  formatCountdown,
  progress,
  remainingMs,
} from '@/core/timer/restTimer';
import { useRestTimer, useServices } from '@/features/boot/ServicesProvider';
import { useNow } from '@/lib/hooks/useNow';
import { Chip, Text, colors, radius, spacing, toast } from '@/ui';
import { formatDuration } from './format';

function TimerButton({
  label,
  icon,
  onPress,
}: {
  label: string;
  icon?: React.ComponentProps<typeof Ionicons>['name'];
  onPress: () => void;
}) {
  return (
    <Pressable
      role="button"
      aria-label={label}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [styles.button, pressed && styles.pressed]}
    >
      {icon ? (
        <Ionicons name={icon} size={20} color={colors.text} />
      ) : (
        <Text variant="label">{label}</Text>
      )}
    </Pressable>
  );
}

/** Rest timer pinned to the bottom of the workout. Never covers the set list. */
export function RestTimerBar() {
  const { restTimer } = useServices();
  const state = useRestTimer((s) => s.state);
  const now = useNow(250, state.status === 'running');
  const t = restTimer.getState();
  const act = (fn: () => Promise<void>) => fn().catch(toast.error);

  if (state.status === 'idle') {
    return (
      <View style={styles.root} testID="rest-timer-idle">
        <Ionicons name="timer-outline" size={20} color={colors.textSecondary} />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.presets}
        >
          {REST_PRESETS_SECONDS.map((s) => (
            <Chip
              key={s}
              label={formatDuration(s)}
              onPress={() => act(() => t.start(s))}
              testID={`rest-preset-${s}`}
            />
          ))}
        </ScrollView>
      </View>
    );
  }

  const remaining = remainingMs(state, now);
  const pct = progress(state, now);
  return (
    <View style={styles.wrapper} testID="rest-timer-running">
      <View style={styles.track}>
        <View style={[styles.fill, { width: `${pct * 100}%` }]} />
      </View>
      <View style={styles.root}>
        <View style={styles.time} aria-live="polite">
          <Text variant="caption" tone={state.status === 'paused' ? 'secondary' : 'accent'}>
            {state.status === 'paused' ? 'REST PAUSED' : 'REST'}
          </Text>
          <Text variant="display" numeric testID="rest-remaining">
            {formatCountdown(remaining)}
          </Text>
        </View>
        <TimerButton label="+15" onPress={() => act(() => t.add(15))} />
        <TimerButton label="+30" onPress={() => act(() => t.add(30))} />
        {state.status === 'paused' ? (
          <TimerButton label="Resume rest timer" icon="play" onPress={() => act(t.resume)} />
        ) : (
          <TimerButton label="Pause rest timer" icon="pause" onPress={() => act(t.pause)} />
        )}
        <TimerButton label="Skip rest" icon="play-skip-forward" onPress={() => act(t.skip)} />
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  wrapper: { backgroundColor: colors.surface },
  root: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    minHeight: 64,
  },
  presets: { gap: spacing.sm },
  track: { height: 3, backgroundColor: colors.border },
  fill: { height: 3, backgroundColor: colors.accent },
  time: { flex: 1 },
  button: {
    minWidth: 48,
    height: 44,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
    paddingHorizontal: spacing.sm,
  },
  pressed: { opacity: 0.7 },
});
