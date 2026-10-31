import { format } from 'date-fns';
import { router } from 'expo-router';

import { formatDurationLong } from '@/core/session/session';
import { formatVolume } from '@/core/units/units';
import { useRepositories } from '@/data/RepositoryProvider';
import { useRecentRecords } from '@/data/queries/history';
import { useProfile } from '@/data/queries/profile';
import { useTemplates } from '@/data/queries/routines';
import { useActiveSession, useRecentSessions } from '@/data/queries/sessions';
import { SyncBadge } from '@/features/account/SyncBadge';
import { WeekActivity } from '@/features/home/WeekActivity';
import { RecordRow } from '@/features/records/RecordRow';
import { ActiveWorkoutCard } from '@/features/workout/ActiveWorkoutCard';
import { startWorkout } from '@/features/workout/startWorkout';
import { greetingFor } from '@/lib/dates';
import { Button, Card, EmptyState, ListRow, Screen, SectionHeader } from '@/ui';

export default function HomeScreen() {
  const now = new Date();
  const repos = useRepositories();
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const records = useRecentRecords(3);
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
      headerRight={<SyncBadge />}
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

      <WeekActivity unit={unit} weekStartsOn={profile.data?.weekStartsOn ?? 1} />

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

      {records.data && records.data.length > 0 ? (
        <>
          <SectionHeader
            title="Recent records"
            right={<Button label="All" variant="ghost" onPress={() => router.push('/records')} />}
          />
          <Card>
            {records.data.map((r, i) => (
              <RecordRow
                key={r.id}
                record={r}
                unit={unit}
                divider={i < records.data!.length - 1}
                onPress={() => router.push(`/exercises/${r.exerciseId}`)}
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
              onPress={() => router.push({ pathname: '/history/[id]', params: { id: s.id } })}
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
    </Screen>
  );
}
