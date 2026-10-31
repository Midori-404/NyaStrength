/**
 * Home "This week" card → week overview, over a real SQLite database.
 * Only Date is faked (starting Wednesday 28 Oct 2026, 12:00) so the week is deterministic;
 * real timers keep React Query and RNTL working normally.
 */
import { fireEvent, screen, within } from '@testing-library/react-native';

import HomeScreen from '@/app/(tabs)/index';
import WeekOverviewScreen from '@/app/week';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, SQUAT, seedWorkout } from '../../../tests/helpers/seedWorkouts';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: { push: jest.Mock } }).router;

const at = (m: number, d: number, h: number) => new Date(2026, m - 1, d, h).getTime();
const MONDAY = at(10, 26, 0);

beforeEach(() => {
  jest.useFakeTimers({
    now: at(10, 28, 12),
    // The faked clock still moves in real time, so waitFor timeouts keep working.
    advanceTimers: true,
    doNotFake: [
      'hrtime',
      'nextTick',
      'performance',
      'queueMicrotask',
      'requestAnimationFrame',
      'cancelAnimationFrame',
      'requestIdleCallback',
      'cancelIdleCallback',
      'setImmediate',
      'clearImmediate',
      'setInterval',
      'clearInterval',
      'setTimeout',
      'clearTimeout',
    ],
  });
});
afterEach(() => {
  jest.useRealTimers();
  jest.clearAllMocks();
  mockParams.current = {};
});

async function withWeeks() {
  const t = await createTestServices();
  const repos = t.services.repositories;
  await seedWorkout(repos, 'Old Push', at(10, 20, 18), [{ exerciseId: BENCH, sets: [[90, 5]] }]);
  await seedWorkout(repos, 'Push Day', at(10, 26, 18), [
    {
      exerciseId: BENCH,
      sets: [
        [100, 5],
        [100, 5],
      ],
    },
  ]);
  await seedWorkout(repos, 'Leg Day', at(10, 28, 8), [{ exerciseId: SQUAT, sets: [[140, 3]] }]);
  return t;
}

describe('Week overview', () => {
  it('the Home "This week" card opens the overview for the current week', async () => {
    const t = await withWeeks();
    const r = await renderWithApp(<HomeScreen />, t.services);
    const card = await screen.findByLabelText(
      'This week: 2 workouts · 1,420 kg. Open week overview',
    );
    await fireEvent.press(card);
    expect(mockRouter.push).toHaveBeenCalledWith({
      pathname: '/week',
      params: { start: String(MONDAY) },
    });
    await r.cleanup();
  });

  it('shows totals, last-week comparison, sets per muscle and each day', async () => {
    const t = await withWeeks();
    mockParams.current = { start: String(MONDAY) };
    const r = await renderWithApp(<WeekOverviewScreen />, t.services);
    expect(await screen.findByLabelText('Workouts: 2 on 2 days')).toBeTruthy();
    expect(screen.getByText('26 Oct – 1 Nov')).toBeTruthy();
    expect(screen.getByText('This week')).toBeTruthy();
    expect(screen.getByLabelText('Volume: 1,420 kg')).toBeTruthy();
    expect(screen.getByLabelText('Sets: 3')).toBeTruthy();
    expect(screen.getByLabelText('Reps: 13')).toBeTruthy();
    // 1,420 vs 450 kg last week.
    expect(await screen.findByText('Last week: 1 workout · 450 kg · volume +216%')).toBeTruthy();
    expect(await screen.findByLabelText('Chest: 2 sets')).toBeTruthy();
    expect(screen.getByLabelText('Quadriceps: 1 set')).toBeTruthy();

    const monday = screen.getByTestId('week-day-0');
    expect(within(monday).getByTestId('history-row-Push Day')).toBeTruthy();
    expect(within(screen.getByTestId('week-day-1')).getByText('Rest day')).toBeTruthy();
    const wednesday = screen.getByTestId('week-day-2');
    expect(within(wednesday).getByText('Today')).toBeTruthy();
    expect(within(wednesday).getByTestId('history-row-Leg Day')).toBeTruthy();
    // Future days are not called rest days.
    expect(within(screen.getByTestId('week-day-3')).queryByText('Rest day')).toBeNull();

    // Workouts open their detail screen.
    await fireEvent.press(within(monday).getByTestId('history-row-Push Day'));
    expect(mockRouter.push).toHaveBeenCalledWith(
      expect.objectContaining({ pathname: '/history/[id]' }),
    );
    await r.cleanup();
  });

  it('browses to previous weeks and back, never into the future', async () => {
    const t = await withWeeks();
    const r = await renderWithApp(<WeekOverviewScreen />, t.services); // no param → this week
    await screen.findByLabelText('Workouts: 2 on 2 days');
    expect(screen.getByTestId('week-next')).toBeDisabled();

    await fireEvent.press(screen.getByTestId('week-prev'));
    expect(await screen.findByText('19 Oct – 25 Oct')).toBeTruthy();
    expect(screen.getByText('Last week')).toBeTruthy();
    expect(await screen.findByLabelText('Workouts: 1 on 1 day')).toBeTruthy();
    expect(
      within(screen.getByTestId('week-day-1')).getByTestId('history-row-Old Push'),
    ).toBeTruthy();
    expect(screen.getByTestId('week-next')).toBeEnabled();

    await fireEvent.press(screen.getByTestId('week-prev'));
    expect(await screen.findByText('No workouts this week')).toBeTruthy();
    expect(screen.getByLabelText('Records: 0')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('week-next'));
    await fireEvent.press(screen.getByTestId('week-next'));
    expect(await screen.findByText('26 Oct – 1 Nov')).toBeTruthy();
    await r.cleanup();
  });

  it('a future or invalid start param falls back to the current week', async () => {
    const t = await withWeeks();
    mockParams.current = { start: String(at(12, 1, 0)) };
    const r = await renderWithApp(<WeekOverviewScreen />, t.services);
    expect(await screen.findByText('26 Oct – 1 Nov')).toBeTruthy();
    await r.cleanup();
  });
});
