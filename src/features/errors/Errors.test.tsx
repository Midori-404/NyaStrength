/**
 * Failures are never silent: a failed load shows an error with "Try again" (and a toast),
 * and a crashing screen shows the crash screen instead of a blank app.
 */
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';

import HistoryDetailScreen from '@/app/history/[id]';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { seedWorkout } from '../../../tests/helpers/seedWorkouts';
import { RouteErrorBoundary } from './RouteErrorBoundary';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
}));
// A device reports its screen size at launch; Jest has no device, so provide one.
jest.mock('react-native-safe-area-context', () => ({
  ...jest.requireActual('react-native-safe-area-context'),
  initialWindowMetrics: {
    frame: { x: 0, y: 0, width: 390, height: 844 },
    insets: { top: 0, left: 0, right: 0, bottom: 0 },
  },
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: { replace: jest.Mock } }).router;

describe('error handling', () => {
  it('a failed load explains itself and can be retried', async () => {
    const t = await createTestServices();
    const id = await seedWorkout(t.services.repositories, 'Push Day', Date.now() - 86_400_000, [
      { exerciseId: builtinIds.exercise('barbell-bench-press'), sets: [[100, 5]] },
    ]);
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const real = t.services.repositories.sessions.summary.bind(t.services.repositories.sessions);
    const summary = jest
      .spyOn(t.services.repositories.sessions, 'summary')
      .mockRejectedValueOnce(new Error('disk I/O error'));
    mockParams.current = { id };
    const r = await renderWithApp(<HistoryDetailScreen />, t.services);
    expect(await screen.findByText("Couldn't load this workout")).toBeTruthy();
    expect(screen.getAllByText(/disk I\/O error/).length).toBeGreaterThanOrEqual(1);
    // The toast says so too, wherever the failure happens.
    expect(screen.getByText("Couldn't load data: disk I/O error")).toBeTruthy();

    summary.mockImplementation(real);
    await fireEvent.press(screen.getByTestId('error-retry'));
    await waitFor(() => expect(screen.getByTestId('history-detail')).toBeTruthy());
    expect(screen.getByText('Push Day')).toBeTruthy();
    errorSpy.mockRestore();
    await r.cleanup();
  });

  it('the crash screen offers to try again or go home', async () => {
    const errorSpy = jest.spyOn(console, 'error').mockImplementation(() => undefined);
    const retry = jest.fn(async () => undefined);
    await render(<RouteErrorBoundary error={new Error('Cannot read property x')} retry={retry} />);
    expect(screen.getByText('Something went wrong on this screen')).toBeTruthy();
    expect(screen.getByText('Cannot read property x')).toBeTruthy();
    await fireEvent.press(screen.getByText('Try again'));
    expect(retry).toHaveBeenCalled();
    await fireEvent.press(screen.getByText('Go to Home'));
    expect(mockRouter.replace).toHaveBeenCalledWith('/');
    errorSpy.mockRestore();
  });
});
