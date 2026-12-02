import Ionicons from '@expo/vector-icons/Ionicons';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { formatSeconds } from '@/core/alarm/alarmSettings';
import { REST_ALARM_ID, alarm as deviceAlarm } from '@/services/alarm';
import { Button, Text, colors, radius, spacing, toast } from '@/ui';

type Ringing = { id: string; title: string | null; snoozeSeconds: number | null };

/**
 * Stop / Snooze for an alarm that rings while the app is open. (With the phone locked, the
 * alarm has its own lock-screen screen; while you use the phone Android only shows a
 * notification, so the app shows these controls too.)
 */
export function AlarmRingingBanner({ alarm = deviceAlarm }: { alarm?: typeof deviceAlarm }) {
  const insets = useSafeAreaInsets();
  const [ringing, setRinging] = useState<Ringing | null>(() => {
    const id = alarm.ringingId();
    return id ? { id, title: null, snoozeSeconds: null } : null;
  });

  useEffect(() => {
    if (!alarm.available) return;
    const offChange = alarm.onChange(({ ringingId, title, snoozeSeconds }) =>
      setRinging(ringingId ? { id: ringingId, title, snoozeSeconds } : null),
    );
    // Missed events while in the background: check again on return.
    const sub = AppState.addEventListener('change', (status) => {
      if (status !== 'active') return;
      const id = alarm.ringingId();
      setRinging((current) =>
        id ? (current?.id === id ? current : { id, title: null, snoozeSeconds: null }) : null,
      );
    });
    return () => {
      offChange();
      sub.remove();
    };
  }, [alarm]);

  if (!ringing) return null;
  const isRest = ringing.id === REST_ALARM_ID;
  const title = ringing.title ?? (isRest ? 'Rest is over' : 'Alarm');
  // Unknown (alarm found on returning to the app): offer Snooze; the alarm knows its length.
  const snooze = ringing.snoozeSeconds;
  const snoozeLabel =
    snooze === null
      ? 'Snooze'
      : isRest
        ? `+${formatSeconds(snooze)} rest`
        : `Snooze ${formatSeconds(snooze)}`;
  const act = (fn: () => Promise<void>) => {
    setRinging(null);
    fn().catch(toast.error);
  };

  return (
    <View
      pointerEvents="box-none"
      style={[styles.host, { top: insets.top + spacing.sm }]}
      testID="alarm-ringing"
    >
      <View style={styles.card} role="alert" aria-live="assertive">
        <View style={styles.header}>
          <Ionicons name="alarm" size={24} color={colors.accent} />
          <Text variant="title">{title}</Text>
        </View>
        <View style={styles.actions}>
          {snooze !== 0 ? (
            <View style={styles.action}>
              <Button
                label={snoozeLabel}
                variant="secondary"
                fullWidth
                onPress={() => act(() => alarm.snooze())}
                testID="alarm-ringing-snooze"
              />
            </View>
          ) : null}
          <View style={styles.action}>
            <Button
              label="Stop"
              fullWidth
              onPress={() => act(() => alarm.stop())}
              testID="alarm-ringing-stop"
            />
          </View>
        </View>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  host: { position: 'absolute', left: spacing.md, right: spacing.md, zIndex: 1000 },
  card: {
    backgroundColor: colors.surface2,
    borderColor: colors.accent,
    borderWidth: 1,
    borderRadius: radius.lg,
    padding: spacing.md,
    gap: spacing.md,
    elevation: 8,
  },
  header: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  actions: { flexDirection: 'row', gap: spacing.sm },
  action: { flex: 1 },
});
