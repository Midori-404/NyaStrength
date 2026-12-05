/**
 * Profile hub: one row per group, each summarising what is set and opening its own page.
 */
import { fireEvent, screen, waitFor, within } from '@testing-library/react-native';

import ProfileScreen from '@/app/(tabs)/profile';
import AboutScreen from '@/app/settings/about';
import AlertSettingsScreen from '@/app/settings/alerts';
import WorkoutSettingsScreen from '@/app/settings/workout';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: { push: jest.Mock } }).router;
afterEach(() => jest.clearAllMocks());

describe('Profile hub', () => {
  it('summarises each group and opens its page', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<ProfileScreen />, t.services);
    const units = await screen.findByTestId('profile-units');
    expect(within(units).getByText('kg · Epley · week starts Monday')).toBeTruthy();
    expect(
      within(screen.getByTestId('profile-workout')).getByText(
        'Rest 2 min · auto-start · suggestions on',
      ),
    ).toBeTruthy();
    for (const [id, to] of [
      ['profile-account', '/settings/account'],
      ['profile-units', '/settings/units'],
      ['profile-workout', '/settings/workout'],
      ['profile-alerts', '/settings/alerts'],
      ['profile-equipment', '/tools/plates'],
      ['profile-data', '/settings/data'],
      ['profile-about', '/settings/about'],
    ] as const) {
      await fireEvent.press(screen.getByTestId(id));
      expect(mockRouter.push).toHaveBeenLastCalledWith(to);
    }
    await r.cleanup();
  });

  it('Workout settings save rep range, target RIR and the RIR column', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<WorkoutSettingsScreen />, t.services);
    await screen.findByTestId('settings-workout');
    await fireEvent.press(await screen.findByLabelText('Decrease Highest reps'));
    await fireEvent.press(screen.getByLabelText('Increase Target reps in reserve'));
    await fireEvent(screen.getByTestId('show-rir'), 'valueChange', true);
    await waitFor(async () => {
      const p = (await t.services.repositories.profile.get()).trainingPrefs;
      expect(p.defaultRepRange).toEqual({ min: 8, max: 11 });
      expect(p.targetRir).toBe(2);
      expect(p.showRir).toBe(true);
    });
    await r.cleanup();
  });

  it('Alerts link to reminders and the alarm; About shows the version', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlertSettingsScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('profile-alarm'));
    expect(mockRouter.push).toHaveBeenLastCalledWith('/alarm');
    await r.cleanup();
    const about = await renderWithApp(<AboutScreen />, t.services);
    expect(await screen.findByTestId('about-version')).toBeTruthy();
    expect(await screen.findByText('684')).toBeTruthy(); // built-in exercises
    await about.cleanup();
  });
});
