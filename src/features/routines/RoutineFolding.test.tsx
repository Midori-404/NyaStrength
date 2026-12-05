/**
 * Editing an existing routine: exercises open folded to a one-line summary; tapping one
 * unfolds its sets; notes hide behind "Add note".
 */
import { fireEvent, screen, within } from '@testing-library/react-native';

import RoutineBuilderScreen from '@/app/routines/[id]';
import { emptyTemplateSet } from '@/core/domain/routine';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
  usePreventRemove: jest.fn(),
}));
jest.setTimeout(60_000);

it('folds saved exercises to a summary and unfolds on tap; notes on request', async () => {
  const t = await createTestServices();
  const set = (kg: number) => ({
    ...emptyTemplateSet(),
    targetRepsMin: 5,
    targetRepsMax: 8,
    targetWeightKg: kg,
  });
  const id = await t.services.repositories.routines.saveTemplate({
    name: 'Push A',
    programId: null,
    dayLabel: null,
    notes: null,
    exercises: [
      {
        exerciseId: builtinIds.exercise('barbell-bench-press'),
        supersetGroupId: null,
        restSeconds: 180,
        instructions: null,
        sets: [{ ...set(40), setType: 'warmup' }, set(85), set(85), set(85)],
      },
    ],
  });
  mockParams.current = { id };
  const r = await renderWithApp(<RoutineBuilderScreen />, t.services);

  const card = await screen.findByTestId('routine-exercise-Barbell Bench Press');
  expect(within(card).getByText('1 warm-up + 3 sets × 5–8 @ 85 kg · rest 3 min')).toBeTruthy();
  expect(within(card).queryByLabelText('Set 2 minimum reps')).toBeNull();

  await fireEvent.press(screen.getByTestId('routine-exercise-toggle-Barbell Bench Press'));
  expect(within(card).getByLabelText('Set 2 minimum reps')).toBeTruthy();
  // RIR is off by default, so no RIR target column.
  expect(within(card).queryByLabelText('Set 2 target reps in reserve')).toBeNull();

  expect(screen.queryByTestId('routine-note-Barbell Bench Press')).toBeNull();
  await fireEvent.press(screen.getByTestId('routine-add-note-Barbell Bench Press'));
  expect(screen.getByTestId('routine-note-Barbell Bench Press')).toBeTruthy();
  await r.cleanup();
});
