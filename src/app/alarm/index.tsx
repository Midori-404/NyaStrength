import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import { router } from 'expo-router';

import { VIBRATION_LABELS, formatSeconds, type AlarmSettings } from '@/core/alarm/alarmSettings';
import { useAlarmSettingsUpdate } from '@/features/alarm/useAlarmSettingsUpdate';
import {
  TEST_RING_SECONDS,
  alarm,
  type AlarmPermissions,
  type AlarmSettingKind,
} from '@/services/alarm';
import { notificationPermission } from '@/services/restNotifications';
import {
  Button,
  Card,
  ListRow,
  Screen,
  SectionHeader,
  SwitchRow,
  Text,
  spacing,
  toast,
} from '@/ui';

/** Phone settings an alarm depends on, in order of importance, with what each one fixes. */
const PERMISSION_ROWS: {
  key: keyof AlarmPermissions;
  kind: AlarmSettingKind;
  title: string;
  why: string;
}[] = [
  {
    key: 'notifications',
    kind: 'notifications',
    title: 'Notifications are off',
    why: 'The alarm screen and its Stop / Snooze buttons need notifications.',
  },
  {
    key: 'exactAlarms',
    kind: 'exactAlarms',
    title: '"Alarms & reminders" is off',
    why: 'Without it, alerts use an ordinary notification instead of the alarm.',
  },
  {
    key: 'fullScreen',
    kind: 'fullScreen',
    title: 'Full-screen alerts are off',
    why: 'Without it, a locked phone shows a notification instead of the alarm screen.',
  },
  {
    key: 'batteryUnrestricted',
    kind: 'battery',
    title: 'Battery optimisation is on',
    why: 'Recommended: some phones delay or silence alarms of optimised apps.',
  },
];

/** What the phone allows, refreshed when returning from its settings. */
function useAlarmPermissions() {
  const query = useQuery({
    queryKey: ['alarm', 'permissions'],
    queryFn: () => alarm.permissions(),
    enabled: alarm.available,
  });
  const { refetch } = query;
  useEffect(() => {
    const sub = AppState.addEventListener('change', (status) => {
      if (status === 'active') void refetch();
    });
    return () => sub.remove();
  }, [refetch]);
  return query;
}

/** Profile → Alerts → Alarm sound & vibration: what rings like an alarm, and how. */
export default function AlarmSettingsScreen() {
  const { settings, update } = useAlarmSettingsUpdate();
  const caps = useQuery({
    queryKey: ['alarm', 'capabilities'],
    queryFn: () => alarm.capabilities(),
    enabled: alarm.available,
  });
  const [ringing, setRinging] = useState(false);
  const permissions = useAlarmPermissions();

  // Notice when a test stops by itself (timeout), and never leave it ringing on leaving.
  useEffect(() => {
    if (!ringing) return;
    const handle = setInterval(() => {
      if (!alarm.isRinging()) setRinging(false);
    }, 500);
    return () => clearInterval(handle);
  }, [ringing]);
  useEffect(() => () => void alarm.stop().catch(() => undefined), []);

  /** Turning an alarm use on: the alarm's controls live in a notification, so ask now. */
  const enable = async (patch: Partial<AlarmSettings>, on: boolean) => {
    if (on) await notificationPermission(true, true);
    update(patch);
    if (on) void permissions.refetch();
  };

  const test = async () => {
    try {
      const started = await alarm.ring(settings, TEST_RING_SECONDS);
      if (!started) toast.show('This phone has no alarm sound or vibration available.');
      setRinging(started);
    } catch (error) {
      toast.error(error);
    }
  };
  const stop = async () => {
    await alarm.stop().catch((e: unknown) => toast.error(e));
    setRinging(false);
  };

  if (!alarm.available) {
    return (
      <Screen title="Alarm sound & vibration" back testID="alarm-settings">
        <Card testID="alarm-unavailable">
          <Text variant="label">Needs the NyaStrength Android app</Text>
          <Text variant="bodySmall" tone="secondary">
            Alarm-style alerts ring like your phone&apos;s alarm clock: loud, on the alarm volume,
            until you stop them. They need the NyaStrength app installed from GitHub (the APK);
            here, alerts use normal notifications.
          </Text>
        </Card>
      </Screen>
    );
  }

  const c = caps.data;
  const toneText =
    settings.tone?.title ?? `Phone default${c?.defaultToneTitle ? ` (${c.defaultToneTitle})` : ''}`;
  const vibrationText = !settings.vibrate
    ? 'Off'
    : c?.hasVibrator === false
      ? 'No vibration motor'
      : c?.hasAmplitudeControl
        ? VIBRATION_LABELS[settings.vibrationStrength]
        : 'On';

  return (
    <Screen title="Alarm sound & vibration" back testID="alarm-settings">
      <SectionHeader title="Ring like an alarm clock for" />
      <Card padded={false}>
        <SwitchRow
          title="Rest timer"
          subtitle={`Snooze = ${formatSeconds(settings.restSnoozeSeconds)} more rest`}
          value={settings.restTimer}
          onChange={(on) => void enable({ restTimer: on }, on)}
          testID="alarm-rest-timer"
        />
        <SwitchRow
          title="Workout reminders"
          subtitle={`Snooze ${settings.reminderSnoozeMinutes} min`}
          value={settings.reminders}
          onChange={(on) => void enable({ reminders: on }, on)}
          testID="alarm-reminders"
          divider={false}
        />
      </Card>
      <PhoneSettings permissions={permissions.data ?? null} />

      <Card padded={false}>
        <ListRow
          title="Sound"
          subtitle={`${toneText} · ${settings.volumePercent === null ? 'phone volume' : `${settings.volumePercent}% volume`}`}
          onPress={() => router.push('/alarm/sound')}
          testID="alarm-tone"
        />
        <ListRow
          title="Vibration"
          subtitle={vibrationText}
          onPress={() => router.push('/alarm/vibration')}
          testID="alarm-vibration"
        />
        <ListRow
          title="Snooze & duration"
          subtitle={`${formatSeconds(settings.restSnoozeSeconds)} · ${settings.reminderSnoozeMinutes} min · stops after ${settings.ringMinutes} min`}
          onPress={() => router.push('/alarm/timing')}
          divider={false}
          testID="alarm-timing"
        />
      </Card>
      <Text variant="caption" tone="tertiary">
        Rings in silent mode, on the alarm volume.
      </Text>

      {ringing ? (
        <Button
          label="Stop alarm"
          variant="danger"
          size="lg"
          fullWidth
          onPress={() => void stop()}
          testID="alarm-stop"
        />
      ) : (
        <Button
          label="Test alarm"
          size="lg"
          fullWidth
          onPress={() => void test()}
          testID="alarm-test"
        />
      )}
    </Screen>
  );
}

/** Each phone setting that weakens the alarm, with a button to the screen that changes it. */
function PhoneSettings({ permissions }: { permissions: AlarmPermissions | null }) {
  if (!permissions) return null;
  const problems = PERMISSION_ROWS.filter((row) => !permissions[row.key]);
  if (problems.length === 0) return <View testID="alarm-permissions-ok" />;
  const open = (kind: AlarmSettingKind) =>
    alarm
      .openSettings(kind)
      .then((opened) => {
        if (!opened) toast.show('Open Settings → Apps → NyaStrength to change this.');
      })
      .catch(toast.error);
  return (
    <View style={styles.block} testID="alarm-permissions">
      <SectionHeader title="Phone settings to allow" />
      <Card padded={false}>
        {problems.map((row, i) => (
          <ListRow
            key={row.key}
            title={row.title}
            subtitle={row.why}
            right={
              <Button
                label="Allow"
                variant="secondary"
                onPress={() => void open(row.kind)}
                testID={`alarm-allow-${row.kind}`}
              />
            }
            divider={i < problems.length - 1}
          />
        ))}
      </Card>
    </View>
  );
}

const styles = StyleSheet.create({ block: { gap: spacing.sm } });
