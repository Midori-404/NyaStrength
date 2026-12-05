/**
 * Exercise detail: Overview (stats, next-time suggestion, one switchable chart), History and
 * Records tabs. Real SQLite database.
 */
import { fireEvent, screen, within } from '@testing-library/react-native';

import ExerciseDetailScreen from '@/app/exercises/[id]/index';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, seedWorkout } from '../../../tests/helpers/seedWorkouts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({
    id: jest.requireActual('@/lib/deterministicIds').builtinIds.exercise('barbell-bench-press'),
  }),
}));
jest.setTimeout(60_000);
const DAY = 86_400_000;

it('shows the overview, one chart at a time, history and records in tabs', async () => {
  const t = await createTestServices();
  const repos = t.services.repositories;
  const now = Date.now();
  await seedWorkout(repos, 'Push 1', now - 9 * DAY, [{ exerciseId: BENCH, sets: [[95, 8]] }]);
  await seedWorkout(repos, 'Push 2', now - 5 * DAY, [{ exerciseId: BENCH, sets: [[97.5, 8]] }]);
  await seedWorkout(repos, 'Push 3', now - DAY, [{ exerciseId: BENCH, sets: [[100, 8]] }]);
  const r = await renderWithApp(<ExerciseDetailScreen />, t.services);

  expect(await screen.findByTestId('stat-best-weight')).toHaveTextContent(/100 kg/);
  expect(screen.getByText('Times done')).toBeTruthy();
  expect(screen.queryByText('Total volume')).toBeNull();
  expect(await screen.findByTestId('exercise-suggestion')).toBeTruthy();

  // One chart, switchable.
  expect(await screen.findByTestId('chart-exercise-weight')).toBeTruthy();
  expect(screen.queryByTestId('chart-exercise-e1rm')).toBeNull();
  await fireEvent.press(within(screen.getByTestId('exercise-metric')).getByLabelText('Est. 1RM'));
  expect(await screen.findByTestId('chart-exercise-e1rm')).toBeTruthy();
  expect(screen.queryByTestId('chart-exercise-weight')).toBeNull();

  // History and Records live in their own tabs.
  expect(screen.queryByText(/Push 2/)).toBeNull();
  await fireEvent.press(within(screen.getByTestId('exercise-tab')).getByLabelText('History'));
  expect(await screen.findByText(/Push 2/)).toBeTruthy();
  expect(screen.queryByTestId('stat-best-weight')).toBeNull();
  await fireEvent.press(within(screen.getByTestId('exercise-tab')).getByLabelText('Records'));
  expect(await screen.findByTestId('exercise-records')).toBeTruthy();
  await r.cleanup();
});
