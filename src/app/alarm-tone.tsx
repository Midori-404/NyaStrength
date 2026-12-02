import Ionicons from '@expo/vector-icons/Ionicons';
import { useQuery } from '@tanstack/react-query';
import { Fragment, useEffect, useState } from 'react';

import { DEFAULT_ALARM_SETTINGS } from '@/core/alarm/alarmSettings';
import { useAlarmSettings, useSaveAlarmSettings } from '@/data/queries/alarm';
import { useServices } from '@/features/boot/ServicesProvider';
import { PREVIEW_SECONDS, alarm, type AlarmTone } from '@/services/alarm';
import { Card, ListRow, Screen, SectionHeader, Text, colors, toast } from '@/ui';

/** Profile → Alarm sound & vibration → Alarm tone: the phone's built-in sounds, with preview. */
export default function AlarmToneScreen() {
  const settings = useAlarmSettings().data ?? DEFAULT_ALARM_SETTINGS;
  const save = useSaveAlarmSettings();
  const { reminders } = useServices();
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
    const next = { ...settings, tone: tone ? { uri: tone.uri, title: tone.title } : null };
    save.mutate(next, {
      onError: (e) => toast.error(e),
      onSuccess: () => {
        if (next.reminders) reminders.rescheduleAll().catch((e: unknown) => toast.error(e));
      },
    });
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
    <Screen title="Alarm tone" back testID="alarm-tone-screen">
      <Text variant="caption" tone="tertiary">
        Tap a sound to choose it and hear it for {PREVIEW_SECONDS} seconds at the alarm volume; tap
        again to stop.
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
