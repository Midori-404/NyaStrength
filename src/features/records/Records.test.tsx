/**
 * Records & badges: earned badges in a strip (all on request), and one row per exercise with
 * its current best. Real SQLite database.
 */
import { fireEvent, screen, within } from '@testing-library/react-native';

import RecordsScreen from '@/app/records/index';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, SQUAT, seedWorkout } from '../../../tests/helpers/seedWorkouts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: { push: jest.Mock } }).router;
const DAY = 86_400_000;

it('shows earned badges, then all; and each exercise once with its best', async () => {
  const t = await createTestServices();
  const repos = t.services.repositories;
  const now = Date.now();
  await seedWorkout(repos, 'A', now - 3 * DAY, [
    { exerciseId: BENCH, sets: [[100, 5]] },
    { exerciseId: SQUAT, sets: [[140, 5]] },
  ]);
  await seedWorkout(repos, 'B', now - 2 * DAY, [{ exerciseId: BENCH, sets: [[102.5, 5]] }]);
  await seedWorkout(repos, 'C', now - DAY, [
    { exerciseId: BENCH, sets: [[105, 3]] },
    { exerciseId: SQUAT, sets: [[145, 5]] },
  ]);
  const r = await renderWithApp(<RecordsScreen />, t.services);

  const strip = await screen.findByTestId('badges-strip');
  expect(within(strip).getByTestId('badge-first_workout')).toBeTruthy();
  expect(screen.queryByTestId('badge-workouts_100')).toBeNull(); // locked: only in "See all"
  await fireEvent.press(screen.getByTestId('badges-toggle'));
  expect(screen.getByTestId('badge-workouts_100')).toBeTruthy();

  // Bench appears once, with its heaviest set; not one row per record.
  const bench = await screen.findByTestId('best-Barbell Bench Press');
  expect(within(bench).getByText(/105 kg × 3/)).toBeTruthy();
  expect(screen.getAllByTestId(/^best-/)).toHaveLength(2);
  await fireEvent.press(bench);
  expect(mockRouter.push).toHaveBeenCalledWith(`/exercises/${BENCH}`);
  await r.cleanup();
});
