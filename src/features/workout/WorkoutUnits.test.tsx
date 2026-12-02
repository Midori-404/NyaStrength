/**
 * Per-workout units and entering a weight in the other unit, end to end over SQLite.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import ActiveWorkoutScreen from '@/app/session/active';
import { toKg } from '@/core/units/units';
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
jest.setTimeout(60_000);

const BENCH = builtinIds.exercise('barbell-bench-press');

async function setup() {
  const t = await createTestServices();
  const sessionId = await t.services.repositories.sessions.start({ name: 'Push Day' });
  await t.services.repositories.sessions.addExercises(sessionId, [BENCH]);
  const r = await renderWithApp(<ActiveWorkoutScreen />, t.services);
  await screen.findByText('Barbell Bench Press');
  const weightCell = () => within(screen.getByTestId('set-row-0')).getByTestId('cell-weight');
  const storedKg = () =>
    (
      t.sqlite
        .prepare(
          'select weight_kg w from workout_sets where deleted_at is null order by position limit 1',
        )
        .get() as { w: number | null }
    ).w;
  return { ...t, ...r, sessionId, weightCell, storedKg };
}

const key = async (k: string) =>
  fireEvent.press(within(screen.getByTestId('keypad')).getByLabelText(k));

describe('weight units per workout', () => {
  it('enters 225 lb in a kg workout: converted exactly, shown in kg', async () => {
    const t = await setup();
    expect(screen.getByLabelText(/^Weights in kilograms/)).toBeTruthy();
    await fireEvent.press(t.weightCell());
    expect(screen.getByText('Weight (kg)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('keypad-unit-lb'));
    expect(screen.getByText('Weight (lb)')).toBeTruthy();
    await key('2');
    await key('2');
    await key('5');
    expect(screen.getByTestId('keypad-conversion')).toHaveTextContent('= 102.06 kg');
    await fireEvent.press(screen.getByTestId('keypad-done'));
    await waitFor(() => expect(t.storedKg()).toBe(toKg(225, 'lb')));
    await waitFor(() => expect(t.weightCell()).toHaveTextContent('102.06'));
    await t.cleanup();
  });

  it('switching the workout to lb shows every weight in lb, without changing stored values', async () => {
    const t = await setup();
    await fireEvent.press(t.weightCell());
    await key('1');
    await key('0');
    await key('0');
    await fireEvent.press(screen.getByTestId('keypad-done'));
    await waitFor(() => expect(t.storedKg()).toBe(100));

    await fireEvent.press(screen.getByTestId('workout-unit'));
    await waitFor(() => expect(screen.getByLabelText(/^Weights in pounds/)).toBeTruthy());
    expect(screen.getByText('This workout is now in pounds')).toBeTruthy();
    await waitFor(() => expect(t.weightCell()).toHaveTextContent('220.46'));
    expect(t.storedKg()).toBe(100);
    await t.cleanup();
  });

  it('switching the keypad unit converts an untouched value and never rounds it away', async () => {
    const t = await setup();
    await t.services.repositories.sessions.setUnit(t.sessionId, 'lb');
    const set = (await t.services.repositories.sessions.getActive())!.exercises[0]!.sets[0]!;
    await t.services.repositories.sessions.updateSet(set.id, { weightKg: toKg(225, 'lb') });
    await waitFor(() => expect(t.weightCell()).toHaveTextContent('225'));

    await fireEvent.press(t.weightCell());
    expect(screen.getByTestId('keypad-value')).toHaveTextContent('225');
    // Look at it in kg, then back in lb, then close: nothing typed, nothing changes.
    await fireEvent.press(screen.getByTestId('keypad-unit-kg'));
    expect(screen.getByTestId('keypad-value')).toHaveTextContent('102.06');
    expect(screen.getByTestId('keypad-conversion')).toHaveTextContent('= 225 lb');
    await fireEvent.press(screen.getByTestId('keypad-unit-lb'));
    expect(screen.getByTestId('keypad-value')).toHaveTextContent('225');
    await fireEvent.press(screen.getByTestId('keypad-unit-kg'));
    await fireEvent.press(screen.getByTestId('keypad-done'));
    await new Promise((r) => setTimeout(r, 600));
    expect(t.storedKg()).toBe(toKg(225, 'lb'));
    await t.cleanup();
  });

  it('typed digits keep their number when the unit is switched after typing', async () => {
    const t = await setup();
    await fireEvent.press(t.weightCell());
    await key('4');
    await key('5');
    // "Oh, that was 45 lb": switch after typing.
    await fireEvent.press(screen.getByTestId('keypad-unit-lb'));
    expect(screen.getByTestId('keypad-value')).toHaveTextContent('45');
    await fireEvent.press(screen.getByTestId('keypad-done'));
    await waitFor(() => expect(t.storedKg()).toBe(toKg(45, 'lb')));
    await t.cleanup();
  });
});
