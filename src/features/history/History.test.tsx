/**
 * History, workout editing and Progress, rendered over a real SQLite database.
 */
import { format } from 'date-fns';
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import HistoryDetailScreen from '@/app/history/[id]';
import HistoryScreen from '@/app/(tabs)/history';
import ProgressScreen from '@/app/(tabs)/progress';
import HomeScreen from '@/app/(tabs)/index';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, SQUAT, seedWorkout } from '../../../tests/helpers/seedWorkouts';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
}));
jest.setTimeout(60_000);
const mockRouter = (
  jest.requireMock('expo-router') as { router: { push: jest.Mock; back: jest.Mock } }
).router;

const DAY = 86_400_000;

async function withHistory() {
  const t = await createTestServices();
  const now = Date.now();
  const w1 = await seedWorkout(t.services.repositories, 'Push Day', now - 3 * DAY, [
    { exerciseId: BENCH, sets: [[100, 5]] },
  ]);
  const w2 = await seedWorkout(t.services.repositories, 'Leg Day', now - 2 * DAY, [
    { exerciseId: SQUAT, sets: [[140, 3]] },
  ]);
  const w3 = await seedWorkout(t.services.repositories, 'Push Again', now - DAY, [
    { exerciseId: BENCH, sets: [[105, 5]] },
  ]);
  return { ...t, w1, w2, w3 };
}

describe('History tab', () => {
  afterEach(() => jest.clearAllMocks());

  it('lists workouts newest first with PR markers, searches, and opens a workout', async () => {
    const t = await withHistory();
    const r = await renderWithApp(<HistoryScreen />, t.services);
    expect(await screen.findByTestId('history-row-Push Again')).toBeTruthy();
    expect(screen.getByTestId('history-row-Leg Day')).toBeTruthy();
    expect(
      within(screen.getByTestId('history-row-Push Again')).getByLabelText(/personal records/),
    ).toBeTruthy();

    // Workouts sit under a month heading with its count; the exercise list is hidden.
    const month = screen.getByTestId(`history-month-${format(Date.now() - DAY, 'yyyy-MM')}`);
    expect(within(month).getByText(/workouts?$/)).toBeTruthy();
    expect(within(screen.getByTestId('history-row-Leg Day')).queryByText(/Squat/)).toBeNull();

    // Search sits behind the search button; while searching, rows show their exercises.
    expect(screen.queryByTestId('history-search')).toBeNull();
    await fireEvent.press(screen.getByTestId('history-search-toggle'));
    await fireEvent.changeText(screen.getByTestId('history-search'), 'squat');
    await waitFor(() => expect(screen.queryByTestId('history-row-Push Again')).toBeNull());
    expect(within(screen.getByTestId('history-row-Leg Day')).getByText(/Squat/)).toBeTruthy();
    await fireEvent.press(screen.getByTestId('history-clear'));
    expect(await screen.findByTestId('history-row-Push Again')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('history-row-Leg Day'));
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/history/[id]',
      params: { id: t.w2 },
    });
    await r.cleanup();
  });

  it('calendar view shows the month total', async () => {
    const t = await withHistory();
    const r = await renderWithApp(<HistoryScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('history-mode-calendar'));
    expect(await screen.findByTestId('history-calendar')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/^Workouts: \d/)).toBeTruthy());
    await r.cleanup();
  });
});

describe('Editing a past workout', () => {
  afterEach(() => jest.clearAllMocks());

  it('corrects a weight, which recalculates totals and records', async () => {
    const t = await withHistory();
    mockParams.current = { id: t.w3 };
    const r = await renderWithApp(<HistoryDetailScreen />, t.services);
    expect(await screen.findByText(/Heaviest weight/i)).toBeTruthy(); // W3 was a bench PR
    await fireEvent.press(screen.getByTestId('history-edit-toggle'));
    const input = screen.getByLabelText('Set 1 weight in kg');
    await fireEvent(input, 'focus');
    await fireEvent.changeText(input, '95');
    await fireEvent(input, 'blur');
    await waitFor(() => {
      const row = t.sqlite
        .prepare('select total_volume_kg v from workout_sessions where id = ?')
        .get(t.w3) as { v: number };
      expect(row.v).toBe(475);
    });
    await waitFor(() => expect(screen.queryByText(/Heaviest weight/i)).toBeNull()); // no longer a PR
    await r.cleanup();
  });

  it('deletes a workout after confirmation', async () => {
    const t = await withHistory();
    mockParams.current = { id: t.w2 };
    const r = await renderWithApp(<HistoryDetailScreen />, t.services);
    await fireEvent.press(await screen.findByLabelText('Workout options'));
    await fireEvent.press(await screen.findByLabelText('Delete workout'));
    await fireEvent.press(await screen.findByTestId('confirm-ok'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect(await t.services.repositories.history.list()).toHaveLength(2);
    await r.cleanup();
  });
});

describe('Progress and Home', () => {
  it('shows totals and the key charts; the rest is one tap away', async () => {
    const t = await withHistory();
    const r = await renderWithApp(<ProgressScreen />, t.services);
    expect(await screen.findByLabelText('Workouts: 3')).toBeTruthy();
    expect(screen.getByTestId('chart-weekly-volume')).toBeTruthy();
    // The bench PR is the exercise chart's headline.
    expect((await screen.findAllByText('105 kg × 5')).length).toBeGreaterThanOrEqual(1);
    expect(screen.getByTestId('progress-hidden-hint')).toHaveTextContent(
      '5 more charts hidden · Customize',
    );
    // Ranges: 1M · 3M · 1Y · All · Custom. A month still includes all three.
    expect(screen.queryByTestId('range-7d')).toBeNull();
    await fireEvent.press(screen.getByTestId('range-30d'));
    expect(await screen.findByLabelText('Workouts: 3')).toBeTruthy();
    // Body measurements and Records open from the header.
    await fireEvent.press(screen.getByTestId('progress-records'));
    expect(mockRouter.push).toHaveBeenCalledWith('/records');
    await r.cleanup();
  });

  it('Home shows this week and the streak', async () => {
    const t = await withHistory();
    const r = await renderWithApp(<HomeScreen />, t.services);
    expect(await screen.findByTestId('week-activity')).toBeTruthy();
    await waitFor(() => expect(screen.getByLabelText(/^Week streak: [1-9]/)).toBeTruthy());
    await r.cleanup();
  });
});
