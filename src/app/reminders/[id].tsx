import { router, useLocalSearchParams } from 'expo-router';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  formatClock,
  hasDay,
  orderedDays,
  toggleDay,
  type ReminderInput,
} from '@/core/reminders/reminders';
import { useProfile } from '@/data/queries/profile';
import { useReminders } from '@/data/queries/reminders';
import { useTemplates } from '@/data/queries/routines';
import { useServices } from '@/features/boot/ServicesProvider';
import { reportScheduling } from '@/features/reminders/notify';
import { errorMessage } from '@/lib/errors';
import {
  Button,
  Card,
  Chip,
  Screen,
  SectionHeader,
  Stepper,
  Text,
  dialogs,
  spacing,
  toast,
} from '@/ui';

const DAY_LABELS = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
const DEFAULT: ReminderInput = {
  weekdays: (1 << 1) | (1 << 3) | (1 << 5),
  hour: 18,
  minute: 0,
  templateId: null,
  enabled: true,
};

function Editor({ id, initial }: { id: string | null; initial: ReminderInput }) {
  const { reminders } = useServices();
  const weekStartsOn = useProfile().data?.weekStartsOn ?? 1;
  const templates = useTemplates().data ?? [];
  const [value, setValue] = useState<ReminderInput>(initial);
  const [error, setError] = useState<string | null>(null);
  const [busy, setBusy] = useState(false);
  const patch = (p: Partial<ReminderInput>) => setValue((v) => ({ ...v, ...p }));

  const save = async () => {
    if (value.weekdays === 0) {
      setError('Choose at least one day');
      return;
    }
    setBusy(true);
    try {
      const result = await reminders.save({ ...value, enabled: true }, id ?? undefined);
      reportScheduling(result, true);
      router.back();
    } catch (e) {
      setError(errorMessage(e));
      setBusy(false);
    }
  };

  const remove = async () => {
    if (!id) return;
    const ok = await dialogs.confirm({
      title: 'Delete this reminder?',
      confirmLabel: 'Delete',
      destructive: true,
    });
    if (!ok) return;
    try {
      await reminders.remove(id);
      router.back();
    } catch (e) {
      toast.error(e);
    }
  };

  return (
    <>
      <SectionHeader title="Days" />
      <View style={styles.days}>
        {orderedDays(weekStartsOn).map((d) => (
          <Chip
            key={d}
            label={DAY_LABELS[d]!}
            selected={hasDay(value.weekdays, d)}
            onPress={() => {
              setError(null);
              patch({ weekdays: toggleDay(value.weekdays, d) });
            }}
            testID={`reminder-day-${DAY_LABELS[d]}`}
          />
        ))}
      </View>
      <SectionHeader title={`Time · ${formatClock(value.hour, value.minute)}`} />
      <Card>
        <View style={styles.time}>
          <Stepper
            label="Hour"
            value={value.hour}
            min={0}
            max={23}
            onChange={(hour) => patch({ hour })}
            format={(h) => String(h).padStart(2, '0')}
            testID="reminder-hour"
          />
          <Stepper
            label="Minute"
            value={value.minute}
            min={0}
            max={55}
            step={5}
            onChange={(minute) => patch({ minute })}
            format={(m) => String(m).padStart(2, '0')}
            testID="reminder-minute"
          />
        </View>
      </Card>
      <SectionHeader title="Routine (optional)" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip
          label="Any workout"
          selected={value.templateId === null}
          onPress={() => patch({ templateId: null })}
        />
        {templates.map((t) => (
          <Chip
            key={t.id}
            label={t.name}
            selected={value.templateId === t.id}
            onPress={() => patch({ templateId: t.id })}
          />
        ))}
      </ScrollView>
      {error ? (
        <Text tone="danger" role="alert">
          {error}
        </Text>
      ) : null}
      <Button
        label="Save reminder"
        onPress={() => void save()}
        loading={busy}
        fullWidth
        size="lg"
        testID="reminder-save"
      />
      {id ? (
        <Button
          label="Delete reminder"
          variant="ghost"
          onPress={() => void remove()}
          testID="reminder-delete"
        />
      ) : null}
    </>
  );
}

export default function ReminderEditScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const isNew = !id || id === 'new';
  const list = useReminders();
  const existing = isNew ? null : list.data?.find((r) => r.id === id);

  return (
    <Screen title={isNew ? 'New reminder' : 'Edit reminder'} back testID="reminder-edit">
      {isNew ? (
        <Editor id={null} initial={DEFAULT} />
      ) : existing ? (
        <Editor
          key={existing.id}
          id={existing.id}
          initial={{
            weekdays: existing.weekdays,
            hour: existing.hour,
            minute: existing.minute,
            templateId: existing.templateName ? existing.templateId : null,
            enabled: existing.enabled,
          }}
        />
      ) : list.isSuccess ? (
        <Text tone="secondary">This reminder no longer exists.</Text>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  days: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  time: { gap: spacing.md },
  chips: { gap: spacing.sm },
});
