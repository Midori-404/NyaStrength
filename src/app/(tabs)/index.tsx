import { format } from 'date-fns';
import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { formatDurationLong } from '@/core/session/session';
import { formatVolume } from '@/core/units/units';
import { useRepositories } from '@/data/RepositoryProvider';
import { useUnitSystem } from '@/data/queries/profile';
import { useTemplates } from '@/data/queries/routines';
import { useActiveSession, useRecentSessions } from '@/data/queries/sessions';
import { ActiveWorkoutCard } from '@/features/workout/ActiveWorkoutCard';
import { startWorkout } from '@/features/workout/startWorkout';
import { greetingFor } from '@/lib/dates';
import { Button, Card, EmptyState, ListRow, Screen, SectionHeader, Text, spacing } from '@/ui';

export default function HomeScreen() {
  const now = new Date();
  const repos = useRepositories();
  const unit = useUnitSystem();
  const active = useActiveSession();
  const templates = useTemplates();
  const recent = useRecentSessions(3);

  // Routines done longest ago (or never) first: a simple "what's next" for a rotating split.
  const quickStart = [...(templates.data ?? [])]
    .sort((a, b) => (a.lastPerformedAt ?? 0) - (b.lastPerformedAt ?? 0))
    .slice(0, 3);

  return (
    <Screen
      title={greetingFor(now.getHours())}
      subtitle={format(now, 'EEEE, d MMMM')}
      testID="home-screen"
    >
      {active.data ? (
        <ActiveWorkoutCard session={active.data} />
      ) : (
        <Button
          label="Start empty workout"
          size="lg"
          fullWidth
          onPress={() => startWorkout(repos)}
          testID="home-start-empty"
        />
      )}

      {!active.data && quickStart.length > 0 ? (
        <>
          <SectionHeader title="Up next" />
          <Card padded={false}>
            {quickStart.map((t, i) => (
              <ListRow
                key={t.id}
                title={t.name}
                subtitle={
                  t.lastPerformedAt
                    ? `Last done ${format(t.lastPerformedAt, 'd MMM')}`
                    : `${t.exerciseCount} exercises · not done yet`
                }
                onPress={() => startWorkout(repos, { templateId: t.id })}
                divider={i < quickStart.length - 1}
                testID={`quick-start-${t.name}`}
              />
            ))}
          </Card>
        </>
      ) : null}

      <SectionHeader title="Recent workouts" />
      {recent.data && recent.data.length > 0 ? (
        <Card padded={false}>
          {recent.data.map((s, i) => (
            <ListRow
              key={s.id}
              title={s.name}
              subtitle={`${format(s.startedAt, 'EEE d MMM')} · ${formatDurationLong(s.durationMs)} · ${formatVolume(s.totalVolumeKg, unit)} ${unit}`}
              onPress={() =>
                router.push({ pathname: '/session/[id]/summary', params: { id: s.id } })
              }
              divider={i < recent.data.length - 1}
            />
          ))}
        </Card>
      ) : recent.isSuccess ? (
        <EmptyState
          icon="barbell-outline"
          title="No workouts yet"
          message="Finished workouts appear here."
        />
      ) : null}

      <SectionHeader title="Tools" />
      <Card padded={false}>
        <ListRow
          title="Plate calculator"
          subtitle="What to load on each side of the bar"
          onPress={() => router.push('/tools/plates')}
        />
        <ListRow
          title="Exercise library"
          subtitle="684 exercises, plus your own"
          onPress={() => router.push('/exercises')}
          divider={false}
        />
      </Card>
      <View style={styles.spacer} />
      <Text variant="caption" tone="tertiary" align="center">
        Weekly activity and personal records arrive with Progress (Phase 4).
      </Text>
    </Screen>
  );
}

const styles = StyleSheet.create({ spacer: { height: spacing.sm } });
