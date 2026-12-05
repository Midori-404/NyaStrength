/**
 * Screen-reader audit of the main screens: every control has a role and a name.
 */
import { screen } from '@testing-library/react-native';
import type { JSX } from 'react';

import HistoryScreen from '@/app/(tabs)/history';
import HomeScreen from '@/app/(tabs)/index';
import ProfileScreen from '@/app/(tabs)/profile';
import AlertSettingsScreen from '@/app/settings/alerts';
import UnitsSettingsScreen from '@/app/settings/units';
import WorkoutSettingsScreen from '@/app/settings/workout';
import ProgressScreen from '@/app/(tabs)/progress';
import WorkoutScreen from '@/app/(tabs)/workout';
import BodyScreen from '@/app/body/index';
import ExerciseLibraryScreen from '@/app/exercises/index';
import HistoryDetailScreen from '@/app/history/[id]';
import RecordsScreen from '@/app/records/index';
import RemindersScreen from '@/app/reminders/index';
import ActiveWorkoutScreen from '@/app/session/active';
import WeekOverviewScreen from '@/app/week';
import { builtinIds } from '@/lib/deterministicIds';
import { unlabelledControls } from '../../../tests/helpers/a11yAudit';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { seedWorkout } from '../../../tests/helpers/seedWorkouts';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
}));
jest.mock('@/services/feedback', () => ({
  feedback: { setCompleted: jest.fn(), restComplete: jest.fn(), selection: jest.fn() },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
jest.setTimeout(120_000);

const BENCH = builtinIds.exercise('barbell-bench-press');

async function withData() {
  const t = await createTestServices();
  const id = await seedWorkout(t.services.repositories, 'Push Day', Date.now() - 2 * 86_400_000, [
    { exerciseId: BENCH, sets: [[100, 5]] },
  ]);
  await seedWorkout(t.services.repositories, 'Push Again', Date.now() - 86_400_000, [
    { exerciseId: BENCH, sets: [[105, 5]] },
  ]);
  return { ...t, id };
}

type Case = [string, () => JSX.Element, string, (id: string) => Record<string, string>];

const SCREENS: Case[] = [
  ['Home', () => <HomeScreen />, 'home-screen', () => ({})],
  ['Workout tab', () => <WorkoutScreen />, 'text:Workout', () => ({})],
  ['Progress', () => <ProgressScreen />, 'progress-screen', () => ({})],
  ['History', () => <HistoryScreen />, 'text:History', () => ({})],
  ['Profile', () => <ProfileScreen />, 'profile-screen', () => ({})],
  ['Week overview', () => <WeekOverviewScreen />, 'week-overview', () => ({})],
  ['Workout detail', () => <HistoryDetailScreen />, 'history-detail', (id) => ({ id })],
  ['Records', () => <RecordsScreen />, 'records-screen', () => ({})],
  ['Body', () => <BodyScreen />, 'text:Body measurements', () => ({})],
  ['Reminders', () => <RemindersScreen />, 'reminders-screen', () => ({})],
  ['Exercise library', () => <ExerciseLibraryScreen />, 'exercise-library', () => ({})],
  ['Settings: workout', () => <WorkoutSettingsScreen />, 'settings-workout', () => ({})],
  ['Settings: units', () => <UnitsSettingsScreen />, 'settings-units', () => ({})],
  ['Settings: alerts', () => <AlertSettingsScreen />, 'settings-alerts', () => ({})],
];

describe('screen-reader audit', () => {
  it.each(SCREENS)('%s: every control has a role and a name', async (_name, ui, ready, params) => {
    const t = await withData();
    mockParams.current = params(t.id);
    const r = await renderWithApp(ui(), t.services);
    if (ready.startsWith('text:')) await screen.findAllByText(ready.slice(5));
    else await screen.findByTestId(ready);
    await new Promise((res) => setTimeout(res, 300));
    expect(unlabelledControls(screen.toJSON())).toEqual([]);
    await r.cleanup();
  });

  it('Live workout: every control has a role and a name', async () => {
    const t = await createTestServices();
    const sid = await t.services.repositories.sessions.start({ name: 'Push Day' });
    await t.services.repositories.sessions.addExercises(sid, [BENCH]);
    const r = await renderWithApp(<ActiveWorkoutScreen />, t.services);
    await screen.findByText('Barbell Bench Press');
    expect(unlabelledControls(screen.toJSON())).toEqual([]);
    await r.cleanup();
  });
});
