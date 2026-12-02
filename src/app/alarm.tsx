import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { AppState, StyleSheet, View } from 'react-native';

import {
  ALARM_VOLUME_CHOICES,
  DEFAULT_ALARM_SETTINGS,
  volumeLabel,
} from '@/core/alarm/alarmSettings';
import { useAlarmSettings, useSaveAlarmSettings } from '@/data/queries/alarm';
import {
  REST_SNOOZE_SECONDS,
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
  SegmentedControl,
  SwitchRow,
  Text,
  spacing,
  toast,
} from '@/ui';

type VolumeKey = 'phone' | '50' | '75' | '100';
const toKey = (v: number | null): VolumeKey => (v === null ? 'phone' : (String(v) as VolumeKey));
const fromKey = (k: VolumeKey): number | null => (k === 'phone' ? null : Number(k));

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

/** Profile → Alarm sound & vibration: how alarm-style alerts ring, and a test. */
export default function AlarmSettingsScreen() {
  const settings = useAlarmSettings().data ?? DEFAULT_ALARM_SETTINGS;
  const save = useSaveAlarmSettings();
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

  const update = (patch: Partial<typeof settings>) =>
    save.mutate({ ...settings, ...patch }, { onError: (e) => toast.error(e) });

  const setRestTimer = async (on: boolean) => {
    update({ restTimer: on });
    if (on) {
      // The alarm's controls live in a notification: ask now, while the reason is obvious.
      await notificationPermission(true, true);
      void permissions.refetch();
    }
  };

  const test = async () => {
    try {
      const started = await alarm.ring(settings, TEST_RING_SECONDS);
      if (!started) toast.show('This phone has no alarm sound or vibration available.');
      setRinging(started);
      void caps.refetch();
    } catch (error) {
      toast.error(error);
    }
  };
  const stop = async () => {
    await alarm.stop().catch((e: unknown) => toast.error(e));
    setRinging(false);
    void caps.refetch();
  };

  if (!alarm.available) {
    return (
      <Screen title="Alarm sound & vibration" back testID="alarm-settings">
        <Card testID="alarm-unavailable">
          <Text variant="label">Needs the NyaStrength Android app</Text>
          <Text variant="bodySmall" tone="secondary">
            Alarm-style alerts ring like your phone&apos;s alarm clock: loud, on the alarm volume,
            with strong vibration until you stop them. They need the NyaStrength app installed from
            GitHub (the APK). They don&apos;t work in Expo Go or the web version, and come to iPhone
            in a later update. Until then, alerts use normal notifications.
          </Text>
        </Card>
      </Screen>
    );
  }

  const c = caps.data;
  const vibrationText = !c
    ? '…'
    : !c.hasVibrator
      ? 'This phone has no vibration motor'
      : c.hasAmplitudeControl
        ? 'Strongest setting, repeating'
        : 'Repeating (this phone has one strength)';

  return (
    <Screen title="Alarm sound & vibration" back testID="alarm-settings">
      <Card padded={false}>
        <ListRow title="Alarm tone" value={c?.defaultToneTitle ?? 'Phone default'} />
        <ListRow
          title="Alarm volume now"
          value={c ? `${c.alarmVolume} of ${c.alarmVolumeMax}` : '…'}
        />
        <ListRow title="Vibration" value={vibrationText} divider={false} />
      </Card>
      <Text variant="caption" tone="tertiary">
        The alarm tone is your phone&apos;s default alarm (choosing another comes in a later
        update). It plays on the alarm volume, so it rings in silent and vibrate mode. With Do Not
        Disturb on, it rings if your Do Not Disturb settings allow alarms (they do by default).
      </Text>

      <SectionHeader title="Use the alarm for" />
      <Card padded={false}>
        <SwitchRow
          title="Rest timer"
          subtitle={`When a rest ends: rings until you stop it, even with the phone locked. Snooze = ${REST_SNOOZE_SECONDS} s more rest.`}
          value={settings.restTimer}
          onChange={(on) => void setRestTimer(on)}
          testID="alarm-rest-timer"
          divider={false}
        />
      </Card>
      <Text variant="caption" tone="tertiary">
        Off: a rest ends with a notification, as before. Workout reminders as alarms come in a later
        update.
      </Text>
      <PhoneSettings permissions={permissions.data ?? null} />

      <SectionHeader title="How it rings" />
      <Card padded={false}>
        <SwitchRow
          title="Vibrate"
          subtitle="Strong, repeating, like an incoming call"
          value={settings.vibrate}
          onChange={(vibrate) => update({ vibrate })}
          testID="alarm-vibrate"
          divider={false}
        />
      </Card>
      <View style={styles.block}>
        <Text variant="label">Alarm volume while ringing</Text>
        <SegmentedControl
          segments={ALARM_VOLUME_CHOICES.map((v) => ({ value: toKey(v), label: volumeLabel(v) }))}
          value={toKey(settings.volumePercent)}
          onChange={(k) => update({ volumePercent: fromKey(k) })}
          accessibilityLabel="Alarm volume while ringing"
          testID="alarm-volume"
        />
        <Text variant="caption" tone="tertiary">
          &quot;Phone&quot; uses your alarm volume as it is. A percentage raises it while ringing
          and puts it back afterwards.
        </Text>
      </View>

      <SectionHeader title="Test" />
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
      <Text variant="caption" tone="tertiary">
        A test rings for up to {TEST_RING_SECONDS} seconds. Try it with the phone on silent.
      </Text>
    </Screen>
  );
}

/** Each phone setting that weakens the alarm, with a button to the screen that changes it. */
function PhoneSettings({ permissions }: { permissions: AlarmPermissions | null }) {
  if (!permissions) return null;
  const problems = PERMISSION_ROWS.filter((row) => !permissions[row.key]);
  if (problems.length === 0) {
    return (
      <Text variant="caption" tone="secondary" testID="alarm-permissions-ok">
        Phone settings are ready: alarms ring on time and show over the lock screen.
      </Text>
    );
  }
  const open = (kind: AlarmSettingKind) =>
    alarm
      .openSettings(kind)
      .then((opened) => {
        if (!opened) toast.show('Open Settings → Apps → NyaStrength to change this.');
      })
      .catch(toast.error);
  return (
    <View style={styles.block} testID="alarm-permissions">
      <SectionHeader title="Phone settings" />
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
      <Text variant="caption" tone="tertiary">
        &quot;Allow&quot; opens the phone&apos;s settings for NyaStrength; come back when done.
      </Text>
    </View>
  );
}

const styles = StyleSheet.create({ block: { gap: spacing.sm } });
