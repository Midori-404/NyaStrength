/**
 * Performance: the workout clock ticks every second; set rows and exercise cards must not
 * re-render because of it (a long workout has dozens of rows).
 */
import { act, fireEvent, screen, within } from '@testing-library/react-native';

import ActiveWorkoutScreen from '@/app/session/active';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock('@/services/feedback', () => ({
  feedback: { setCompleted: jest.fn(), restComplete: jest.fn(), selection: jest.fn() },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));

// Count real renders (after memo comparison) of SetRow and ExerciseCard.
const mockRenders = { setRow: 0, card: 0 };
jest.mock('./SetRow', () => {
  const actual = jest.requireActual('./SetRow');
  const inner = actual.SetRow.type;
  const Counted = jest.requireActual('react').memo((p: object) => {
    mockRenders.setRow += 1;
    return inner(p);
  }, actual.SetRow.compare);
  return { ...actual, SetRow: Counted };
});
jest.mock('./ExerciseCard', () => {
  const actual = jest.requireActual('./ExerciseCard');
  const inner = actual.ExerciseCard.type;
  const Counted = jest.requireActual('react').memo((p: object) => {
    mockRenders.card += 1;
    return inner(p);
  }, actual.ExerciseCard.compare);
  return { ...actual, ExerciseCard: Counted };
});
jest.setTimeout(60_000);

describe('live workout rendering', () => {
  it('the ticking clock does not re-render exercise cards or set rows', async () => {
    const t = await createTestServices();
    const repos = t.services.repositories;
    const id = await repos.sessions.start({ name: 'Push Day' });
    await repos.sessions.addExercises(id, [
      builtinIds.exercise('barbell-bench-press'),
      builtinIds.exercise('barbell-back-squat'),
      builtinIds.exercise('pull-up'),
    ]);
    const r = await renderWithApp(<ActiveWorkoutScreen />, t.services);
    await screen.findByText('Pull-Up');
    await act(async () => {
      await new Promise((res) => setTimeout(res, 300));
    });
    const before = { ...mockRenders };
    expect(before.setRow).toBeGreaterThanOrEqual(9);

    // Let the clock tick a few times.
    await act(async () => {
      await new Promise((res) => setTimeout(res, 3200));
    });
    expect(mockRenders.card - before.card).toBe(0);
    expect(mockRenders.setRow - before.setRow).toBe(0);

    // Completing one set re-renders only a few rows, not the whole workout.
    const beforeTap = { ...mockRenders };
    const firstRow = screen.getAllByTestId('set-row-0')[0]!;
    await fireEvent.press(within(firstRow).getByTestId('complete-0'));
    await act(async () => {
      await new Promise((res) => setTimeout(res, 500));
    });
    const rowRenders = mockRenders.setRow - beforeTap.setRow;
    expect(rowRenders).toBeLessThanOrEqual(3);
    await r.cleanup();
  });
});
