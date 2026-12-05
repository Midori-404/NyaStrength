/**
 * Account screens over the real app services, with an in-memory cloud double.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';

import ForgotPasswordScreen from '@/app/account/forgot-password';
import ResetPasswordScreen from '@/app/account/reset-password';
import SignInScreen from '@/app/account/sign-in';
import ProfileScreen from '@/app/(tabs)/profile';
import AccountSettingsScreen from '@/app/settings/account';
import HomeScreen from '@/app/(tabs)/index';
import { OWNER_KEY } from '@/sync/engine';
import { builtinIds } from '@/lib/deterministicIds';
import { createFakeCloud } from '../../../tests/helpers/fakeCloud';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { seedWorkout } from '../../../tests/helpers/seedWorkouts';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
}));
jest.setTimeout(60_000);
const mockRouter = (
  jest.requireMock('expo-router') as {
    router: { push: jest.Mock; back: jest.Mock; replace: jest.Mock };
  }
).router;

async function withCloud(options?: { requireConfirmation?: boolean }) {
  const fake = createFakeCloud(options);
  const t = await createTestServices({ cloud: fake.cloud });
  await t.services.account.init();
  return { ...t, fake };
}

afterEach(() => {
  jest.clearAllMocks();
  mockParams.current = {};
});

describe('Account & sync', () => {
  it('without a cloud configuration the Profile explains that data stays on the device', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<ProfileScreen />, t.services);
    expect(await screen.findByText('Works offline · cloud backup not set up')).toBeTruthy();
    await r.cleanup();
    const page = await renderWithApp(<AccountSettingsScreen />, t.services);
    expect(await screen.findByText('Cloud backup is not set up in this build')).toBeTruthy();
    await page.cleanup();
  });

  it('validates the form, reports a wrong password, then signs in and syncs', async () => {
    const t = await withCloud();
    await seedWorkout(t.services.repositories, 'Push', Date.now() - 86_400_000, [
      { exerciseId: builtinIds.exercise('barbell-bench-press'), sets: [[100, 5]] },
    ]);
    t.fake.addAccount('me@example.com', 'correct horse');
    const r = await renderWithApp(<SignInScreen />, t.services);

    await fireEvent.press(await screen.findByTestId('auth-submit'));
    expect(screen.getByText('Enter your email')).toBeTruthy();
    expect(screen.getByText('Enter your password')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('auth-email'), 'me@example.com');
    await fireEvent.changeText(screen.getByTestId('auth-password'), 'wrong password');
    await fireEvent.press(screen.getByTestId('auth-submit'));
    expect(await screen.findByText('Wrong email or password.')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('auth-password'), 'correct horse');
    await fireEvent.press(screen.getByTestId('auth-submit'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    await waitFor(() => expect(t.services.account.store.getState().status).toBe('idle'));
    await act(() => t.services.account.requestSync('manual'));
    expect(t.fake.state.pushes.some((p) => 'workout_sessions' in p)).toBe(true);
    await r.cleanup();
  });

  it('Profile shows the account, its sync state, and signs out keeping data', async () => {
    const t = await withCloud();
    t.fake.addAccount('me@example.com', 'correct horse');
    await t.services.account.signIn('me@example.com', 'correct horse');
    await t.services.account.requestSync('manual');
    const hub = await renderWithApp(<ProfileScreen />, t.services);
    expect(await screen.findByText('Signed in · me@example.com')).toBeTruthy();
    await hub.cleanup();
    const r = await renderWithApp(<AccountSettingsScreen />, t.services);
    expect(await screen.findByText('me@example.com')).toBeTruthy();
    await waitFor(() => expect(screen.getByTestId('sync-status')).toHaveTextContent('Synced'));

    await fireEvent.press(screen.getByTestId('account-sign-out'));
    await fireEvent.press(await screen.findByText('Sign out, keep data on this device'));
    expect(await screen.findByTestId('account-sign-in')).toBeTruthy();
    await r.cleanup();
  });

  it('Home shows a sync badge only while signed in', async () => {
    const t = await withCloud();
    const r = await renderWithApp(<HomeScreen />, t.services);
    await screen.findByTestId('home-screen');
    expect(screen.queryByTestId('sync-badge')).toBeNull();
    t.fake.addAccount('me@example.com', 'correct horse');
    await act(async () => {
      await t.services.account.signIn('me@example.com', 'correct horse');
      await t.services.account.requestSync('manual');
    });
    expect(await screen.findByLabelText('Sync: Synced. Open account settings')).toBeTruthy();
    await r.cleanup();
  });

  it("asks before mixing this device's data into a different account", async () => {
    const t = await withCloud();
    await seedWorkout(t.services.repositories, 'Old account workout', Date.now() - 86_400_000, [
      { exerciseId: builtinIds.exercise('barbell-bench-press'), sets: [[100, 5]] },
    ]);
    await t.services.repositories.kv.set(OWNER_KEY, 'previous-account');
    t.fake.addAccount('new@example.com', 'correct horse');
    const r = await renderWithApp(<SignInScreen />, t.services);
    await fireEvent.changeText(await screen.findByTestId('auth-email'), 'new@example.com');
    await fireEvent.changeText(screen.getByTestId('auth-password'), 'correct horse');
    await fireEvent.press(screen.getByTestId('auth-submit'));
    expect(await screen.findByText('This device has data from another account')).toBeTruthy();
    expect(t.fake.state.pushes).toEqual([]);

    await fireEvent.press(screen.getByText("Add this device's workouts to this account"));
    await waitFor(() =>
      expect(t.fake.state.pushes.some((p) => 'workout_sessions' in p)).toBe(true),
    );
    await act(() => t.services.account.requestSync('manual'));
    await r.cleanup();
  });

  it('sign-up with email confirmation asks the user to check their inbox', async () => {
    const t = await withCloud({ requireConfirmation: true });
    const r = await renderWithApp(<SignInScreen />, t.services);
    await fireEvent.press(await screen.findByLabelText('Create account'));
    await fireEvent.changeText(screen.getByTestId('auth-email'), 'new@example.com');
    await fireEvent.changeText(screen.getByTestId('auth-password'), 'short');
    await fireEvent.changeText(screen.getByTestId('auth-confirm'), 'different');
    await fireEvent.press(screen.getByTestId('auth-submit'));
    expect(screen.getByText('Use at least 8 characters')).toBeTruthy();
    expect(screen.getByText('Passwords do not match')).toBeTruthy();

    await fireEvent.changeText(screen.getByTestId('auth-password'), 'long enough');
    await fireEvent.changeText(screen.getByTestId('auth-confirm'), 'long enough');
    await fireEvent.press(screen.getByTestId('auth-submit'));
    expect(await screen.findByTestId('sign-up-check-inbox')).toBeTruthy();
    expect(t.services.account.store.getState().user).toBeNull();
    await r.cleanup();
  });

  it('password reset: send the link, open it, choose a new password', async () => {
    const t = await withCloud();
    t.fake.addAccount('me@example.com', 'old password');
    const r1 = await renderWithApp(<ForgotPasswordScreen />, t.services);
    await fireEvent.changeText(await screen.findByTestId('reset-email'), 'me@example.com');
    await fireEvent.press(screen.getByTestId('reset-send'));
    expect(await screen.findByTestId('reset-sent')).toBeTruthy();
    expect(t.fake.state.resetEmails).toEqual(['me@example.com']);
    await r1.cleanup();

    mockParams.current = { code: 'reset-me@example.com' };
    const t2 = { ...t };
    const r2 = await renderWithApp(<ResetPasswordScreen />, t2.services);
    expect(await screen.findByText('Signed in as me@example.com')).toBeTruthy();
    await fireEvent.changeText(screen.getByTestId('new-password'), 'new password');
    await fireEvent.changeText(screen.getByTestId('new-password-confirm'), 'new password');
    await fireEvent.press(screen.getByTestId('save-password'));
    await waitFor(() => expect(mockRouter.replace).toHaveBeenCalledWith('/profile'));
    await r2.cleanup();
    // The new password works.
    await expect(t.fake.cloud.auth.signIn('me@example.com', 'new password')).resolves.toMatchObject(
      {
        email: 'me@example.com',
      },
    );
  });

  it('an expired reset link explains what to do', async () => {
    const t = await withCloud();
    mockParams.current = { code: 'nope' };
    const r = await renderWithApp(<ResetPasswordScreen />, t.services);
    expect(await screen.findByText('This link has expired. Request a new one.')).toBeTruthy();
    expect(screen.getByText('Send a new link')).toBeTruthy();
    await r.cleanup();
  });
});
