/**
 * New exercise: only name, primary muscle, equipment and logging type up front; the rest
 * under "More details". Real SQLite database.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import NewExerciseScreen from '@/app/exercises/new';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.setTimeout(60_000);

it('creates an exercise from the essentials, with optional details on request', async () => {
  const t = await createTestServices();
  const r = await renderWithApp(<NewExerciseScreen />, t.services);
  await fireEvent.changeText(await screen.findByTestId('exercise-name'), 'Landmine Press');

  // Required choices are explained when missing.
  await fireEvent.press(screen.getByTestId('exercise-save'));
  expect((await screen.findAllByText(/choose|select|required/i)).length).toBeGreaterThan(0);

  await fireEvent.press(screen.getByTestId('exercise-primary'));
  await fireEvent.press(await screen.findByLabelText('Shoulders'));
  await fireEvent.press(screen.getByTestId('exercise-equipment'));
  await fireEvent.press(await screen.findByLabelText('Barbell'));
  expect(within(screen.getByTestId('exercise-primary')).getByText('Shoulders')).toBeTruthy();

  // Details stay hidden until asked for.
  expect(screen.queryByText('One side at a time')).toBeNull();
  await fireEvent.press(screen.getByTestId('exercise-more'));
  await fireEvent(screen.getByRole('switch', { name: /One side at a time/ }), 'valueChange', true);

  await fireEvent.press(screen.getByTestId('exercise-save'));
  await waitFor(async () => {
    const [listed] = await t.services.repositories.exercises.list({ customOnly: true });
    expect(await t.services.repositories.exercises.get(listed!.id)).toMatchObject({
      name: 'Landmine Press',
      primaryMuscle: 'shoulders',
      equipment: 'barbell',
      isUnilateral: true,
    });
  });
  await r.cleanup();
});
