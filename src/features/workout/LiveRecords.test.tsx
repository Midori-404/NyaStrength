import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import ActiveWorkoutScreen from '@/app/session/active';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, seedWorkout } from '../../../tests/helpers/seedWorkouts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn() },
}));
jest.mock('@/services/feedback', () => ({
  feedback: { setCompleted: jest.fn(), restComplete: jest.fn(), selection: jest.fn() },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));
jest.setTimeout(60_000);

it('suggests the next target and celebrates a new heaviest set live', async () => {
  const t = await createTestServices();
  const repos = t.services.repositories;
  await seedWorkout(repos, 'Before', Date.now() - 2 * 86_400_000, [
    { exerciseId: BENCH, sets: [[80, 9]] },
  ]);
  const id = await repos.sessions.start();
  await repos.sessions.addExercises(id, [BENCH]);
  const r = await renderWithApp(<ActiveWorkoutScreen />, t.services);

  // Spec example: last time 80 × 9 → suggest 80 × 10 or 82.5 × 8.
  const suggestion = await screen.findByTestId('suggestion-Barbell Bench Press');
  // The card shows the first option; the label (and the sheet) has both.
  expect(within(suggestion).getByText('80 kg × 10')).toBeTruthy();
  expect(suggestion.props.accessibilityLabel ?? suggestion.props['aria-label']).toMatch(
    /80 kg × 10 or 82\.5 kg × 8/,
  );
  await fireEvent.press(suggestion);
  await fireEvent.press(await screen.findByLabelText('Fill empty sets with 82.5 kg × 8'));
  await waitFor(() => {
    const rows = t.sqlite
      .prepare(
        `select weight_kg w, reps r from workout_sets s join workout_session_exercises e on e.id = s.session_exercise_id
         where e.session_id = ? and s.deleted_at is null order by s.position`,
      )
      .all(id);
    expect(rows).toEqual([{ w: 82.5, r: 8 }]);
  });

  // 82.5 kg beats the previous best of 80 kg → live record toast.
  await fireEvent.press(within(screen.getByTestId('set-row-0')).getByTestId('complete-0'));
  expect(await screen.findByText('🏆 New heaviest set: 82.5 kg × 8')).toBeTruthy();
  await r.cleanup();
});
