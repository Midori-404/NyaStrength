import { router } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';

import { describeDays, formatClock, nextOccurrence } from '@/core/reminders/reminders';
import { useAlarmSettings } from '@/data/queries/alarm';
import { useProfile } from '@/data/queries/profile';
import { useReminders } from '@/data/queries/reminders';
import { useServices } from '@/features/boot/ServicesProvider';
import { reportScheduling } from '@/features/reminders/notify';
import { useToday } from '@/lib/hooks/useToday';
import { alarm } from '@/services/alarm';
import { format } from 'date-fns';
import { Button, Card, EmptyState, ListRow, Screen, Text, colors, spacing, toast } from '@/ui';

export default function RemindersScreen() {
  const { reminders } = useServices();
  const list = useReminders();
  const weekStartsOn = useProfile().data?.weekStartsOn ?? 1;
  const now = useToday();
  const items = list.data ?? [];
  const asAlarm = useAlarmSettings().data?.reminders ?? false;

  return (
    <Screen title="Workout reminders" back testID="reminders-screen">
      {!reminders.available ? (
        <Card>
          <Text tone="secondary">
            Reminders are notifications on your phone: set them up in the iOS or Android app.
          </Text>
        </Card>
      ) : null}
      {list.isSuccess && items.length === 0 ? (
        <EmptyState
          icon="alarm-outline"
          title="No reminders yet"
          message="Get a notification on your training days, at the time you choose."
        />
      ) : null}
      {items.length ? (
        <Card padded={false}>
          {items.map((r, i) => {
            const next = r.enabled ? nextOccurrence(r, now) : null;
            return (
              <ListRow
                key={r.id}
                title={`${formatClock(r.hour, r.minute)} · ${describeDays(r.weekdays, weekStartsOn)}`}
                subtitle={[
                  r.templateName ?? 'Any workout',
                  next ? `next ${format(next, 'EEE d MMM')}` : r.enabled ? null : 'off',
                ]
                  .filter(Boolean)
                  .join(' · ')}
                onPress={() => router.push({ pathname: '/reminders/[id]', params: { id: r.id } })}
                divider={i < items.length - 1}
                testID={`reminder-${formatClock(r.hour, r.minute)}`}
                right={
                  <View style={styles.switch}>
                    <Switch
                      value={r.enabled}
                      onValueChange={(enabled) =>
                        reminders
                          .setEnabled(r.id, enabled)
                          .then((result) => reportScheduling(result, enabled))
                          .catch((e: unknown) => toast.error(e))
                      }
                      aria-label={`Reminder at ${formatClock(r.hour, r.minute)} on`}
                      trackColor={{ false: colors.border, true: colors.accent }}
                      thumbColor={colors.text}
                      ios_backgroundColor={colors.border}
                      testID={`reminder-switch-${formatClock(r.hour, r.minute)}`}
                    />
                  </View>
                }
              />
            );
          })}
        </Card>
      ) : null}
      <Button
        label="Add reminder"
        onPress={() => router.push({ pathname: '/reminders/[id]', params: { id: 'new' } })}
        fullWidth
        testID="reminder-add"
      />
      {alarm.available ? (
        <Card padded={false}>
          <ListRow
            title="Ring like an alarm clock"
            subtitle="Loud, on the alarm volume, with Snooze, until you stop it"
            value={asAlarm ? 'On' : 'Off'}
            onPress={() => router.push('/alarm')}
            divider={false}
            testID="reminders-alarm-mode"
          />
        </Card>
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({ switch: { paddingLeft: spacing.sm } });
