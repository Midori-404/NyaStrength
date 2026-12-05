/**
 * Home: one clear start button for the routine due next, the week, and the latest record.
 * Workout tab: compact routine rows with ▶ and a "Next" tag. Real SQLite database.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import HomeScreen from '@/app/(tabs)/index';
import WorkoutScreen from '@/app/(tabs)/workout';
import { emptyTemplateSet } from '@/core/domain/routine';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, SQUAT } from '../../../tests/helpers/seedWorkouts';

jest.mock('expo-router', () => ({
  router: {
    push: jest.fn(),
    back: jest.fn(),
    replace: jest.fn(),
    navigate: jest.fn(),
    canGoBack: () => true,
  },
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: Record<string, jest.Mock> })
  .router;

afterEach(() => jest.clearAllMocks());

async function withRoutines() {
  const t = await createTestServices();
  const repos = t.services.repositories;
  const routine = (name: string, exerciseId: string) =>
    repos.routines.saveTemplate({
      name,
      programId: null,
      dayLabel: null,
      notes: null,
      exercises: [
        {
          exerciseId,
          supersetGroupId: null,
          restSeconds: null,
          instructions: null,
          sets: [emptyTemplateSet()],
        },
      ],
    });
  const push = await routine('Push A', BENCH);
  const legs = await routine('Legs A', SQUAT);
  /** Does a routine the way a user would: start it, log its first set, finish. */
  const perform = async (templateId: string, weightKg = 100) => {
    const id = await repos.sessions.start({ templateId });
    const set = (await repos.sessions.get(id))!.exercises[0]!.sets[0]!;
    await repos.sessions.completeSet(set.id, { weightKg, reps: 5 });
    await repos.sessions.finish(id);
  };
  return { t, repos, push, legs, perform };
}

describe('Home', () => {
  it('a new user gets one start button and an empty state', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<HomeScreen />, t.services);
    expect(await screen.findByText('No workouts yet')).toBeTruthy();
    expect(screen.getByTestId('home-start-empty')).toBeTruthy();
    expect(screen.queryByTestId('home-next')).toBeNull();
    await r.cleanup();
  });

  it('offers the routine done longest ago, starts it, and shows the latest record', async () => {
    const { t, repos, push, perform } = await withRoutines();
    // Push A done twice (the second time heavier: a record); Legs A never → Legs A is next.
    await perform(push);
    await perform(push, 105);
    const r = await renderWithApp(<HomeScreen />, t.services);
    const next = await screen.findByTestId('home-next');
    expect(within(next).getByText('Legs A')).toBeTruthy();
    expect(await screen.findByTestId('home-latest-record')).toBeTruthy();
    expect(screen.queryByText('No workouts yet')).toBeNull();

    await fireEvent.press(screen.getByTestId('home-other-routines'));
    expect(mockRouter.navigate).toHaveBeenCalledWith('/workout');

    await fireEvent.press(screen.getByText('Start Legs A'));
    await waitFor(async () => expect((await repos.sessions.getActive())?.name).toBe('Legs A'));
    await r.cleanup();
  });
});

describe('Workout tab', () => {
  it('lists routines as rows with a Next tag; ▶ starts one', async () => {
    const { t, repos, legs, perform } = await withRoutines();
    await perform(legs);
    const r = await renderWithApp(<WorkoutScreen />, t.services);
    const push = await screen.findByTestId('routine-Push A');
    expect(within(push).getByText('Next')).toBeTruthy();
    expect(within(screen.getByTestId('routine-Legs A')).queryByText('Next')).toBeNull();
    await fireEvent.press(screen.getByTestId('start-Push A'));
    await waitFor(async () => expect((await repos.sessions.getActive())?.name).toBe('Push A'));
    await r.cleanup();
  });
});
