/**
 * Regression: tapping "Next" and then a digit before the previous value finished saving must
 * put the digit in the NEW field. Focus changes are synchronous; saves happen afterwards.
 */
import { act, waitFor } from '@testing-library/react-native';

import { useProfile } from '@/data/queries/profile';
import { useActiveSession } from '@/data/queries/sessions';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { useWorkoutController } from './useWorkoutController';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('@/services/feedback', () => ({
  feedback: { setCompleted: jest.fn(), restComplete: jest.fn(), selection: jest.fn() },
}));
jest.setTimeout(30_000);

type Controller = ReturnType<typeof useWorkoutController>;

function Harness({ onReady }: { onReady: (c: Controller, ready: boolean) => void }) {
  const session = useActiveSession();
  const profile = useProfile();
  const c = useWorkoutController(session.data ?? null, profile.data);
  onReady(c, Boolean(session.data && profile.data));
  return null;
}

it('a digit typed right after "Next" goes to the next field', async () => {
  const t = await createTestServices();
  const repos = t.services.repositories;
  const sessionId = await repos.sessions.start();
  await repos.sessions.addExercises(sessionId, [builtinIds.exercise('barbell-bench-press')]);
  const ex = (await repos.sessions.get(sessionId))!.exercises[0]!;
  const setId = ex.sets[0]!.id;

  let c!: Controller;
  let ready = false;
  const r = await renderWithApp(
    <Harness
      onReady={(controller, isReady) => {
        c = controller;
        ready = isReady;
      }}
    />,
    t.services,
  );
  await waitFor(() => expect(ready).toBe(true));

  await act(async () => {
    await c.focusCell(setId, ex.id, 'weight');
    c.pressKey('9');
    c.pressKey('0');
    // "Next" starts saving 90 kg; the digit arrives before that save completes.
    const pending = c.next();
    c.pressKey('6');
    await pending;
    await c.done();
  });

  await waitFor(() => {
    const row = t.sqlite
      .prepare('select weight_kg w, reps r from workout_sets where id = ?')
      .get(setId);
    expect(row).toEqual({ w: 90, r: 6 });
  });
  await r.cleanup();
});
