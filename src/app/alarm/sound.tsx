import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useEffect, useState } from 'react';

import { ALARM_VOLUME_CHOICES, volumeLabel } from '@/core/alarm/alarmSettings';
import { useAlarmSettingsUpdate } from '@/features/alarm/useAlarmSettingsUpdate';
import { PREVIEW_SECONDS, alarm, type AlarmTone } from '@/services/alarm';
import { Card, ListRow, Screen, SectionHeader, SegmentedControl, Text, colors, toast } from '@/ui';

type VolumeKey = 'phone' | '50' | '75' | '100';
const toKey = (v: number | null): VolumeKey => (v === null ? 'phone' : (String(v) as VolumeKey));
const fromKey = (k: VolumeKey): number | null => (k === 'phone' ? null : Number(k));

/** Alarm sound & vibration → Sound: volume, and the phone's built-in sounds with preview. */
export default function AlarmSoundScreen() {
  const { settings, update } = useAlarmSettingsUpdate();
  const tones = useQuery({
    queryKey: ['alarm', 'tones'],
    queryFn: () => alarm.tones(),
    enabled: alarm.available,
    staleTime: Infinity,
  });
  const caps = useQuery({
    queryKey: ['alarm', 'capabilities'],
    queryFn: () => alarm.capabilities(),
    enabled: alarm.available,
  });
  const [previewing, setPreviewing] = useState<string | null>(null);

  // A preview never outlives the screen.
  useEffect(() => () => void alarm.stop().catch(() => undefined), []);

  const choose = (tone: AlarmTone | null) => {
    const key = tone?.uri ?? 'default';
    if (previewing === key) {
      // Second tap on the playing tone: stop the preview.
      setPreviewing(null);
      void alarm.stop().catch(toast.error);
      return;
    }
    const next = update({ tone: tone ? { uri: tone.uri, title: tone.title } : null });
    setPreviewing(key);
    alarm.preview(tone?.uri ?? null, next).catch(toast.error);
  };

  const selected = settings.tone?.uri ?? null;
  const check = (on: boolean) =>
    on ? <Ionicons name="checkmark" size={22} color={colors.accent} /> : undefined;
  const list = tones.data ?? [];
  const groups = [
    { title: 'Alarm sounds', items: list.filter((t) => t.kind === 'alarm') },
    { title: 'Ringtones', items: list.filter((t) => t.kind === 'ringtone') },
  ].filter((g) => g.items.length > 0);

  return (
    <Screen title="Sound" back testID="alarm-tone-screen">
      <SectionHeader title="Volume while ringing" />
      <SegmentedControl
        segments={ALARM_VOLUME_CHOICES.map((v) => ({ value: toKey(v), label: volumeLabel(v) }))}
        value={toKey(settings.volumePercent)}
        onChange={(k) => update({ volumePercent: fromKey(k) })}
        accessibilityLabel="Alarm volume while ringing"
        testID="alarm-volume"
      />
      <Text variant="caption" tone="tertiary">
        {settings.volumePercent === null
          ? 'Uses your alarm volume as it is'
          : 'Raised while ringing, then put back'}
        {caps.data ? ` · now ${caps.data.alarmVolume} of ${caps.data.alarmVolumeMax}` : ''}
      </Text>
      <SectionHeader title="Tone" />
      <Text variant="caption" tone="tertiary">
        Tap to choose and hear it for {PREVIEW_SECONDS} s; tap again to stop.
      </Text>
      <Card padded={false}>
        <ListRow
          title="Phone default"
          subtitle={caps.data?.defaultToneTitle ?? undefined}
          right={check(selected === null)}
          onPress={() => choose(null)}
          divider={false}
          testID="tone-default"
        />
      </Card>
      {tones.isPending ? (
        <Text tone="secondary">Loading sounds…</Text>
      ) : groups.length === 0 ? (
        <Text tone="secondary" testID="tones-empty">
          This phone didn&apos;t list any built-in sounds. The phone default is used.
        </Text>
      ) : (
        groups.map((group) => (
          <Fragment key={group.title}>
            <SectionHeader title={group.title} />
            <Card padded={false}>
              {group.items.map((tone, i) => (
                <ListRow
                  key={tone.uri}
                  title={tone.title}
                  right={check(selected === tone.uri)}
                  onPress={() => choose(tone)}
                  divider={i < group.items.length - 1}
                  testID={`tone-${tone.title}`}
                />
              ))}
            </Card>
          </Fragment>
        ))
      )}
    </Screen>
  );
}
