import { format } from 'date-fns';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { useRepositories } from '@/data/RepositoryProvider';
import { useRecentRecords } from '@/data/queries/history';
import { useProfile } from '@/data/queries/profile';
import { useTemplates } from '@/data/queries/routines';
import { useActiveSession, useRecentSessions } from '@/data/queries/sessions';
import { SyncBadge } from '@/features/account/SyncBadge';
import { WeekActivity } from '@/features/home/WeekActivity';
import { formatRecordValue } from '@/features/records/format';
import { nextRoutine } from '@/features/routines/nextRoutine';
import { ActiveWorkoutCard } from '@/features/workout/ActiveWorkoutCard';
import { startWorkout } from '@/features/workout/startWorkout';
import { greetingFor } from '@/lib/dates';
import { Button, Card, EmptyState, ListRow, Screen, Tag, Text, spacing } from '@/ui';

export default function HomeScreen() {
  const now = new Date();
  const repos = useRepositories();
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const records = useRecentRecords(1);
  const active = useActiveSession();
  const templates = useTemplates();
  const recent = useRecentSessions(1);
  const next = nextRoutine(templates.data ?? []);
  const latest = records.data?.[0];

  return (
    <Screen
      title={greetingFor(now.getHours())}
      subtitle={format(now, 'EEEE, d MMMM')}
      headerRight={<SyncBadge />}
      testID="home-screen"
    >
      {active.data ? (
        <ActiveWorkoutCard session={active.data} />
      ) : next ? (
        <Card style={styles.next} testID="home-next">
          <View style={styles.nextLine}>
            <Text variant="caption" tone="secondary">
              Up next
            </Text>
            {next.dayLabel ? <Tag label={next.dayLabel} tone="accent" /> : null}
          </View>
          <View>
            <Text variant="heading" numberOfLines={1}>
              {next.name}
            </Text>
            <Text variant="bodySmall" tone="secondary">
              {next.exerciseCount} exercise{next.exerciseCount === 1 ? '' : 's'} ·{' '}
              {next.lastPerformedAt
                ? `last done ${format(next.lastPerformedAt, 'd MMM')}`
                : 'not done yet'}
            </Text>
          </View>
          <Button
            label={`Start ${next.name}`}
            size="lg"
            fullWidth
            onPress={() => startWorkout(repos, { templateId: next.id })}
            testID="home-start-next"
          />
          <View style={styles.links}>
            <Button
              label="Empty workout"
              variant="ghost"
              onPress={() => startWorkout(repos)}
              testID="home-start-empty"
            />
            <Button
              label="Other routines"
              variant="ghost"
              onPress={() => router.navigate('/workout')}
              testID="home-other-routines"
            />
          </View>
        </Card>
      ) : (
        <Button
          label="Start empty workout"
          size="lg"
          fullWidth
          onPress={() => startWorkout(repos)}
          testID="home-start-empty"
        />
      )}

      <WeekActivity unit={unit} weekStartsOn={profile.data?.weekStartsOn ?? 1} />

      {latest ? (
        <Card padded={false}>
          <ListRow
            title="Latest record"
            subtitle={`${latest.exerciseName} · ${format(latest.achievedAt, 'd MMM')}`}
            value={formatRecordValue(latest, unit)}
            onPress={() => router.push('/records')}
            divider={false}
            testID="home-latest-record"
          />
        </Card>
      ) : null}

      {recent.isSuccess && recent.data.length === 0 && !active.data ? (
        <EmptyState
          icon="barbell-outline"
          title="No workouts yet"
          message="Start one above. Finished workouts appear in History."
        />
      ) : null}
    </Screen>
  );
}

const styles = StyleSheet.create({
  next: { gap: spacing.md },
  nextLine: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  links: { flexDirection: 'row', justifyContent: 'space-between', marginTop: -spacing.sm },
});
