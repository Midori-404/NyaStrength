/**
 * End-to-end test of the live workout screen against a real SQLite database:
 * keypad entry → persisted values → one-tap completion → rest timer → undo → finish.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import ActiveWorkoutScreen from '@/app/session/active';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

// jest.mock is hoisted above imports, so the mock router must be created inside the factory.
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
const mockRouter = (jest.requireMock('expo-router') as { router: { replace: jest.Mock } }).router;
jest.mock('@/services/feedback', () => ({
  feedback: { setCompleted: jest.fn(), restComplete: jest.fn(), selection: jest.fn() },
}));
jest.mock('expo-keep-awake', () => ({
  activateKeepAwakeAsync: jest.fn(async () => undefined),
  deactivateKeepAwake: jest.fn(async () => undefined),
}));

// Each test seeds a full database (684 exercises) and renders the whole screen.
jest.setTimeout(30_000);

const BENCH = builtinIds.exercise('barbell-bench-press');

async function setup() {
  const t = await createTestServices();
  // RIR is off by default; these tests log it.
  const { trainingPrefs } = await t.services.repositories.profile.get();
  await t.services.repositories.profile.update({
    trainingPrefs: { ...trainingPrefs, showRir: true },
  });
  const sessionId = await t.services.repositories.sessions.start({ name: 'Push Day' });
  await t.services.repositories.sessions.addExercises(sessionId, [BENCH]);
  const r = await renderWithApp(<ActiveWorkoutScreen />, t.services);
  await screen.findByText('Barbell Bench Press');
  const setRow = (i: number) => within(screen.getByTestId(`set-row-${i}`));
  const dbSet = (position: number) =>
    t.sqlite
      .prepare(
        'select weight_kg w, reps r, rir, is_completed c from workout_sets where deleted_at is null and position = ? order by position',
      )
      .get(position) as { w: number | null; r: number | null; rir: number | null; c: number };
  return { ...t, ...r, sessionId, setRow, dbSet };
}

const key = async (k: string) =>
  fireEvent.press(within(screen.getByTestId('keypad')).getByLabelText(k));

describe('live workout', () => {
  afterEach(() => jest.clearAllMocks());

  it('enters weight and reps with the keypad and saves them to the database', async () => {
    const t = await setup();
    await fireEvent.press(t.setRow(0).getByTestId('cell-weight'));
    expect(screen.getByTestId('keypad')).toBeTruthy();
    await key('8');
    await key('2');
    await key('Decimal point');
    await key('5');
    expect(screen.getByTestId('keypad-value')).toHaveTextContent('82.5');
    await fireEvent.press(screen.getByLabelText('Next field'));
    await key('8');
    await fireEvent.press(screen.getByLabelText('Next field')); // → RIR
    await key('2');
    await fireEvent.press(screen.getByTestId('keypad-done'));
    await waitFor(() => expect(t.dbSet(0)).toEqual({ w: 82.5, r: 8, rir: 2, c: 0 }));
    expect(screen.queryByTestId('keypad')).toBeNull();
    await t.cleanup();
  });

  it('completes a set in one tap, starts the rest timer and can undo', async () => {
    const t = await setup();
    await t.services.repositories.sessions.updateSet(
      (await t.services.repositories.sessions.getActive())!.exercises[0]!.sets[0]!.id,
      { weightKg: 100, reps: 5 },
    );
    await waitFor(() => expect(t.setRow(0).getByTestId('cell-weight')).toHaveTextContent('100'));

    await fireEvent.press(t.setRow(0).getByTestId('complete-0'));
    await waitFor(() => expect(t.dbSet(0).c).toBe(1));
    await screen.findByTestId('rest-timer-running');
    expect(t.services.restTimer.getState().state.status).toBe('running');
    expect(t.notifications).toHaveLength(1); // background alert scheduled
    expect(screen.getByTestId('set-row-1')).toBeTruthy();

    // Tapping again undoes the accidental completion.
    await fireEvent.press(t.setRow(0).getByTestId('complete-0'));
    await waitFor(() => expect(t.dbSet(0).c).toBe(0));
    expect(t.dbSet(0)).toMatchObject({ w: 100, r: 5 });

    await fireEvent.press(screen.getByLabelText('Skip rest'));
    await screen.findByTestId('rest-timer-idle');
    await t.cleanup();
  });

  it('guides the user to the missing value instead of saving an incomplete set', async () => {
    const t = await setup();
    await fireEvent.press(t.setRow(0).getByTestId('complete-0'));
    await screen.findByText('Enter the weight first');
    expect(screen.getByTestId('keypad')).toBeTruthy(); // keypad opened on the weight
    expect(t.dbSet(0).c).toBe(0);
    await key('6');
    await key('0');
    await fireEvent.press(screen.getByTestId('keypad-done'));
    await fireEvent.press(t.setRow(0).getByTestId('complete-0'));
    await screen.findByText('Enter the reps first');
    expect(t.dbSet(0)).toMatchObject({ w: 60, c: 0 });
    await t.cleanup();
  });

  it('pre-fills from the previous workout so a set completes with one tap', async () => {
    const t = await createTestServices();
    const repos = t.services.repositories;
    const first = await repos.sessions.start();
    await repos.sessions.addExercises(first, [BENCH]);
    const s1 = (await repos.sessions.get(first))!.exercises[0]!.sets[0]!.id;
    await repos.sessions.completeSet(s1, { weightKg: 80, reps: 8 });
    await repos.sessions.finish(first);
    const second = await repos.sessions.start();
    await repos.sessions.addExercises(second, [BENCH]);

    const r = await renderWithApp(<ActiveWorkoutScreen />, t.services);
    await screen.findByText('Barbell Bench Press');
    const row = within(screen.getByTestId('set-row-0'));
    expect(row.getByText('80×8')).toBeTruthy(); // previous column
    await fireEvent.press(row.getByTestId('complete-0'));
    await waitFor(() => {
      const set = t.sqlite
        .prepare(
          'select weight_kg w, reps r, is_completed c from workout_sets s join workout_session_exercises e on e.id = s.session_exercise_id where e.session_id = ? and s.position = 0',
        )
        .get(second);
      expect(set).toEqual({ w: 80, r: 8, c: 1 });
    });
    await r.cleanup();
  });

  it('finishes the workout after confirmation and opens the summary', async () => {
    const t = await setup();
    const setId = (await t.services.repositories.sessions.getActive())!.exercises[0]!.sets[0]!.id;
    await t.services.repositories.sessions.completeSet(setId, { weightKg: 100, reps: 5 });
    await waitFor(() => expect(t.setRow(0).getByTestId('complete-0')).toBeChecked());
    await fireEvent.press(screen.getByTestId('finish-workout'));
    const ok = await screen.findByTestId('confirm-ok');
    await fireEvent.press(ok);
    await waitFor(
      () =>
        expect(mockRouter.replace).toHaveBeenCalledWith({
          pathname: '/session/[id]/summary',
          params: { id: t.sessionId, fresh: '1' },
        }),
      { timeout: 5000 },
    );
    const row = t.sqlite
      .prepare('select status, total_volume_kg v, total_sets s from workout_sessions where id = ?')
      .get(t.sessionId);
    expect(row).toEqual({ status: 'completed', v: 500, s: 1 });
    await t.cleanup();
  });

  it('the ⋯ menu pauses and resumes, and cancels the workout after confirmation', async () => {
    const t = await setup();
    await fireEvent.press(screen.getByTestId('workout-menu'));
    await fireEvent.press(await screen.findByLabelText('Pause workout'));
    const chip = await screen.findByTestId('workout-paused');
    await fireEvent.press(chip);
    await waitFor(() => expect(screen.queryByTestId('workout-paused')).toBeNull());

    await fireEvent.press(screen.getByTestId('workout-menu'));
    await fireEvent.press(await screen.findByLabelText('Cancel workout'));
    await fireEvent.press(await screen.findByTestId('confirm-ok'));
    await waitFor(() =>
      expect(
        t.sqlite.prepare('select deleted_at d from workout_sessions where id = ?').get(t.sessionId),
      ).toMatchObject({ d: expect.any(Number) }),
    );
    await t.cleanup();
  });
});
