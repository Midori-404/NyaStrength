/**
 * Exercise library "Custom" category: shows only the user's own exercises.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import ExerciseLibraryScreen from '@/app/exercises/index';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.setTimeout(60_000);

const custom = (name: string, primaryMuscle: 'shoulders' | 'chest') => ({
  name,
  primaryMuscle,
  secondaryMuscles: [],
  equipment: 'barbell' as const,
  category: 'compound' as const,
  movementPattern: 'vertical_push' as const,
  loadType: 'weight_reps' as const,
  instructions: [],
  isUnilateral: false,
});

describe('Exercise library: Custom category', () => {
  it('filters to custom exercises and combines with muscle chips', async () => {
    const t = await createTestServices();
    await t.services.repositories.exercises.create(custom('Landmine Press', 'shoulders'));
    await t.services.repositories.exercises.create(custom('Floor Press Special', 'chest'));
    const r = await renderWithApp(<ExerciseLibraryScreen />, t.services);
    expect(await screen.findByText(/^\d{3} exercises$/)).toBeTruthy();

    await fireEvent.press(screen.getByTestId('filter-custom'));
    expect(await screen.findByText('2 exercises')).toBeTruthy();
    expect(screen.getByTestId('filter-custom')).toBeSelected();

    await fireEvent.press(screen.getByText('Chest'));
    expect(await screen.findByText('1 exercise')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('filter-custom'));
    expect(screen.getByTestId('filter-custom')).not.toBeSelected();
    await waitFor(() => expect(screen.getByText(/^\d{2,3} exercises$/)).toBeTruthy());
    await r.cleanup();
  });

  it('explains how to add one when there are none yet', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<ExerciseLibraryScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('filter-custom'));
    expect(await screen.findByText('0 exercises')).toBeTruthy();
    expect(await screen.findByText('No custom exercises yet')).toBeTruthy();
    await r.cleanup();
  });
});
