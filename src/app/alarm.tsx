import { useQuery } from '@tanstack/react-query';
import { useEffect, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import {
  ALARM_VOLUME_CHOICES,
  DEFAULT_ALARM_SETTINGS,
  volumeLabel,
} from '@/core/alarm/alarmSettings';
import { useAlarmSettings, useSaveAlarmSettings } from '@/data/queries/alarm';
import { TEST_RING_SECONDS, alarm } from '@/services/alarm';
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

const styles = StyleSheet.create({ block: { gap: spacing.sm } });
