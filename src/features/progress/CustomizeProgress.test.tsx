/**
 * Choosing what the Progress tab shows: hide, reorder, persist, reset. Real SQLite underneath.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';

import ProgressScreen from '@/app/(tabs)/progress';
import { normalizeProgressLayout } from '@/core/analytics/progressLayout';
import { PROGRESS_LAYOUT_KEY } from '@/data/queries/preferences';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { BENCH, seedWorkout } from '../../../tests/helpers/seedWorkouts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.setTimeout(60_000);

const DAY = 86_400_000;
// Top-level sections only (the exercise section contains its own chart-exercise-* charts).
const SECTION_IDS = /^(section-|chart-(weekly|workout)-)/;

async function withData() {
  const t = await createTestServices();
  const now = Date.now();
  await seedWorkout(t.services.repositories, 'Push', now - 2 * DAY, [
    { exerciseId: BENCH, sets: [[100, 5]] },
  ]);
  await seedWorkout(t.services.repositories, 'Push 2', now - DAY, [
    { exerciseId: BENCH, sets: [[102.5, 5]] },
  ]);
  return t;
}

const storedLayout = async (t: Awaited<ReturnType<typeof createTestServices>>) =>
  normalizeProgressLayout(await t.services.repositories.kv.get(PROGRESS_LAYOUT_KEY, z.unknown()));

const order = () => screen.getAllByTestId(SECTION_IDS).map((n) => n.props.testID as string);

describe('Customize Progress', () => {
  it('shows every section by default', async () => {
    const t = await withData();
    const r = await renderWithApp(<ProgressScreen />, t.services);
    await screen.findByLabelText('Workouts: 2');
    expect(order()).toEqual([
      'section-summary',
      'chart-weekly-volume',
      'chart-weekly-workouts',
      'chart-workout-volume',
      'chart-workout-reps',
      'chart-workout-duration',
      'section-exercise',
      'section-records',
    ]);
    await r.cleanup();
  });

  it('hides sections and moves them, and the choice is saved', async () => {
    const t = await withData();
    const r = await renderWithApp(<ProgressScreen />, t.services);
    await screen.findByLabelText('Workouts: 2');

    await fireEvent.press(screen.getByTestId('progress-customize'));
    expect(await screen.findByTestId('customize-progress')).toBeTruthy();
    await fireEvent(screen.getByTestId('customize-toggle-volumePerWorkout'), 'valueChange', false);
    await fireEvent(screen.getByTestId('customize-toggle-repsPerWorkout'), 'valueChange', false);
    await waitFor(() => expect(screen.queryByTestId('chart-workout-volume')).toBeNull());
    expect(screen.queryByTestId('chart-workout-reps')).toBeNull();

    // Records to the top: up past the 7 sections above it; the extra press is a no-op.
    for (let i = 0; i < 8; i++) await fireEvent.press(screen.getByTestId('customize-up-records'));
    expect(screen.getByTestId('customize-up-records')).toBeDisabled();
    await fireEvent.press(screen.getByTestId('customize-done'));

    await waitFor(() => expect(order()[0]).toBe('section-records'));
    expect(order()).toEqual([
      'section-records',
      'section-summary',
      'chart-weekly-volume',
      'chart-weekly-workouts',
      'chart-workout-duration',
      'section-exercise',
    ]);

    await waitFor(async () => {
      const saved = await storedLayout(t);
      expect(saved[0]).toEqual({ id: 'records', visible: true });
      expect(saved.find((i) => i.id === 'volumePerWorkout')?.visible).toBe(false);
    });
    await r.cleanup();
  });

  it('restores the saved layout on the next visit, and Reset goes back to the default', async () => {
    const t = await withData();
    await t.services.repositories.kv.set(PROGRESS_LAYOUT_KEY, [
      { id: 'exercise', visible: true },
      { id: 'summary', visible: false },
    ]);
    const r = await renderWithApp(<ProgressScreen />, t.services);
    await screen.findByTestId('section-exercise');
    await waitFor(() => expect(order()[0]).toBe('section-exercise'));
    expect(screen.queryByTestId('section-summary')).toBeNull();

    await fireEvent.press(screen.getByTestId('progress-customize'));
    await fireEvent.press(await screen.findByTestId('customize-reset'));
    await waitFor(() => expect(order()[0]).toBe('section-summary'));
    expect(order()).toHaveLength(8);
    expect(screen.getByTestId('customize-reset')).toBeDisabled();
    await r.cleanup();
  });

  it('hiding everything leaves a way back', async () => {
    const t = await withData();
    await t.services.repositories.kv.set(
      PROGRESS_LAYOUT_KEY,
      normalizeProgressLayout(null).map((i) => ({ ...i, visible: false })),
    );
    const r = await renderWithApp(<ProgressScreen />, t.services);
    expect(await screen.findByText('Everything is hidden')).toBeTruthy();
    await fireEvent.press(screen.getByText('Customize'));
    expect(await screen.findByTestId('customize-progress')).toBeTruthy();
    expect(screen.getByText('Done · 0 shown')).toBeTruthy();
    await r.cleanup();
  });
});
