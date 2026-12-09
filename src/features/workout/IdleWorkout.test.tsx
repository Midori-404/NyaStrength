/**
 * The idle setting in Profile → Workout, and the watcher that finishes a forgotten workout.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import WorkoutSettingsScreen from '@/app/settings/workout';
import { useToastStore } from '@/ui/overlays/store';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH } from '../../../tests/helpers/seedWorkouts';
import { IdleWorkoutWatcher } from './IdleWorkoutWatcher';

const mockPath = { current: '/session/active' };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  usePathname: () => mockPath.current,
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: Record<string, jest.Mock> })
  .router;
afterEach(() => jest.clearAllMocks());
const MIN = 60_000;

it('the idle time is chosen in Profile → Workout (30 min by default)', async () => {
  const t = await createTestServices();
  const r = await renderWithApp(<WorkoutSettingsScreen />, t.services);
  const row = await screen.findByTestId('idle-finish');
  expect(row).toHaveTextContent(/30 min/);
  await fireEvent.press(row);
  await fireEvent.press(await screen.findByLabelText('1 h'));
  await waitFor(async () =>
    expect((await t.services.repositories.profile.get()).trainingPrefs.autoFinishIdleMinutes).toBe(
      60,
    ),
  );
  await fireEvent.press(screen.getByTestId('idle-finish'));
  await fireEvent.press(await screen.findByLabelText('Never (off)'));
  await waitFor(async () =>
    expect(
      (await t.services.repositories.profile.get()).trainingPrefs.autoFinishIdleMinutes,
    ).toBeNull(),
  );
  await r.cleanup();
});

it('finishes a workout left idle, says so, and shows its summary', async () => {
  const t = await createTestServices();
  const repos = t.services.repositories;
  const id = await repos.sessions.start({ name: 'Push' });
  await repos.sessions.addExercises(id, [BENCH]);
  const set = (await repos.sessions.get(id))!.exercises[0]!.sets[0]!;
  await repos.sessions.completeSet(set.id, { weightKg: 100, reps: 5 });
  const last = (await repos.sessions.get(id))!.lastActivityAt;

  // 31 minutes later (default idle time: 30 min).
  const r = await renderWithApp(<IdleWorkoutWatcher now={() => last + 31 * MIN} />, t.services);
  await waitFor(() =>
    expect(mockRouter.replace).toHaveBeenCalledWith({
      pathname: '/session/[id]/summary',
      params: { id },
    }),
  );
  expect(await repos.sessions.getActive()).toBeNull();
  const ended = t.sqlite
    .prepare('select ended_at e from workout_sessions where id = ?')
    .get(id) as { e: number };
  expect(ended.e).toBe(last); // ended at the last activity, not 31 minutes later
  expect(useToastStore.getState().toasts.at(-1)?.message).toMatch(
    /Push was finished after 30 min without activity/,
  );
  await r.cleanup();
});

it('leaves an active workout alone before the idle time', async () => {
  const t = await createTestServices();
  const repos = t.services.repositories;
  const id = await repos.sessions.start({ name: 'Push' });
  await repos.sessions.addExercises(id, [BENCH]);
  const set = (await repos.sessions.get(id))!.exercises[0]!.sets[0]!;
  await repos.sessions.completeSet(set.id, { weightKg: 100, reps: 5 });
  const last = (await repos.sessions.get(id))!.lastActivityAt;
  const r = await renderWithApp(<IdleWorkoutWatcher now={() => last + 29 * MIN} />, t.services);
  await new Promise((res) => setTimeout(res, 300));
  expect(await repos.sessions.getActive()).not.toBeNull();
  expect(mockRouter.replace).not.toHaveBeenCalled();
  await r.cleanup();
});
