/**
 * Alarm settings screen with a stand-in for the native Android module.
 */
import { act, fireEvent, screen, waitFor, within } from '@testing-library/react-native';
import { AppState } from 'react-native';
import { z } from 'zod';

import AlarmSettingsScreen from '@/app/alarm';
import { ALARM_SETTINGS_KEY, DEFAULT_ALARM_SETTINGS } from '@/core/alarm/alarmSettings';
import type { FakeAlarm } from '../../../tests/helpers/fakeAlarm';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
const mockRouter = (jest.requireMock('expo-router') as { router: { push: jest.Mock } }).router;
// Created inside the factory (jest.mock is hoisted above declarations), read back below.
jest.mock('../../../modules/nya-alarm', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use imports
  const fake = require('../../../tests/helpers/fakeAlarm').createFakeAlarm();
  return { NyaAlarm: fake.native, __fake: fake };
});
jest.mock('@/services/restNotifications', () => ({
  notificationPermission: jest.fn(async () => true),
}));
const fake = (jest.requireMock('../../../modules/nya-alarm') as { __fake: FakeAlarm }).__fake;
const mockNative = fake.native;
jest.setTimeout(60_000);

afterEach(() => fake.reset());

describe('Alarm sound & vibration', () => {
  it("shows the phone's alarm tone, volume and vibration support", async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    expect(await screen.findByText('Phone default (Morning Glory)')).toBeTruthy();
    expect(screen.getByText('5 of 7')).toBeTruthy();
    expect(screen.getByText('Repeating, strength adjustable')).toBeTruthy();
    await r.cleanup();
  });

  it('saves the choices and tests the alarm with them; Stop stops it', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByText(/Morning Glory/);
    await fireEvent(screen.getByTestId('alarm-vibrate'), 'valueChange', false);
    await fireEvent.press(screen.getByLabelText('75%'));
    await waitFor(async () =>
      expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toEqual({
        ...DEFAULT_ALARM_SETTINGS,
        vibrate: false,
        volumePercent: 75,
      }),
    );

    await fireEvent.press(screen.getByTestId('alarm-test'));
    expect(mockNative.startRingingAsync).toHaveBeenCalledWith({
      toneUri: null,
      vibrate: false,
      vibrationAmplitude: 255,
      volumePercent: 75,
      timeoutSeconds: 30,
    });
    await fireEvent.press(await screen.findByTestId('alarm-stop'));
    expect(mockNative.stopRingingAsync).toHaveBeenCalled();
    expect(await screen.findByTestId('alarm-test')).toBeTruthy();
    await r.cleanup();
  });

  it('notices when a test stops by itself, and stops ringing when leaving the screen', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByText(/Morning Glory/);
    await fireEvent.press(screen.getByTestId('alarm-test'));
    await screen.findByTestId('alarm-stop');
    // The native timeout stops it.
    fake.state.testRinging = false;
    await act(async () => {
      await new Promise((res) => setTimeout(res, 700));
    });
    expect(screen.getByTestId('alarm-test')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('alarm-test'));
    (mockNative.stopRingingAsync as jest.Mock).mockClear();
    await r.cleanup();
    expect(mockNative.stopRingingAsync).toHaveBeenCalled();
  });

  it('turns on the rest-timer alarm, asking for notifications', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByText(/Morning Glory/);
    expect(screen.getByTestId('alarm-permissions-ok')).toBeTruthy();
    await fireEvent(screen.getByTestId('alarm-rest-timer'), 'valueChange', true);
    await waitFor(async () =>
      expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toMatchObject({
        restTimer: true,
      }),
    );
    const { notificationPermission } = jest.requireMock('@/services/restNotifications') as {
      notificationPermission: jest.Mock;
    };
    expect(notificationPermission).toHaveBeenCalledWith(true, true);
    await r.cleanup();
  });

  it('lists the phone settings that weaken the alarm, each opening its settings screen', async () => {
    fake.state.permissions = {
      exactAlarms: false,
      fullScreen: false,
      notifications: true,
      batteryUnrestricted: false,
    };
    const appStateHandlers: ((status: string) => void)[] = [];
    const original = AppState.addEventListener;
    AppState.addEventListener = ((_type: string, handler: (status: string) => void) => {
      appStateHandlers.push(handler);
      return { remove: () => undefined };
    }) as unknown as typeof AppState.addEventListener;
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByTestId('alarm-permissions');
    expect(screen.getByText('"Alarms & reminders" is off')).toBeTruthy();
    expect(screen.getByText('Full-screen alerts are off')).toBeTruthy();
    expect(screen.getByText('Battery optimisation is on')).toBeTruthy();
    expect(screen.queryByText('Notifications are off')).toBeNull();
    await fireEvent.press(screen.getByTestId('alarm-allow-fullScreen'));
    expect(mockNative.openSettingsAsync).toHaveBeenCalledWith('fullScreen');

    // Back from the phone's settings with everything allowed: the list goes away.
    fake.state.permissions = {
      exactAlarms: true,
      fullScreen: true,
      notifications: true,
      batteryUnrestricted: true,
    };
    await act(async () => {
      for (const handler of appStateHandlers) handler('active');
    });
    expect(await screen.findByTestId('alarm-permissions-ok')).toBeTruthy();
    expect(screen.queryByTestId('alarm-permissions')).toBeNull();
    AppState.addEventListener = original;
    await r.cleanup();
  });

  it('sets strength, ring time and snooze lengths; the test rings with them', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByText(/Morning Glory/);
    await fireEvent.press(screen.getByLabelText('Gentle'));
    const pick = (group: string, label: string) =>
      fireEvent.press(within(screen.getByTestId(group)).getByLabelText(label));
    await pick('alarm-ring-minutes', '10 min');
    await pick('alarm-rest-snooze', '1 min');
    await pick('alarm-reminder-snooze', '15 min');
    await waitFor(async () =>
      expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toMatchObject({
        vibrationStrength: 'gentle',
        ringMinutes: 10,
        restSnoozeSeconds: 60,
        reminderSnoozeMinutes: 15,
      }),
    );
    await fireEvent.press(screen.getByTestId('alarm-test'));
    expect(mockNative.startRingingAsync).toHaveBeenCalledWith(
      expect.objectContaining({ vibrationAmplitude: 85 }),
    );
    // Strength only applies while vibrating.
    await fireEvent(screen.getByTestId('alarm-vibrate'), 'valueChange', false);
    expect(screen.queryByTestId('alarm-strength')).toBeNull();
    await r.cleanup();
  });

  it('reminders as alarms: turning it on re-schedules the reminders', async () => {
    const t = await createTestServices();
    const spy = jest.spyOn(t.services.reminders, 'rescheduleAll');
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByText(/Morning Glory/);
    await fireEvent(screen.getByTestId('alarm-reminders'), 'valueChange', true);
    await waitFor(() => expect(spy).toHaveBeenCalled());
    expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toMatchObject({
      reminders: true,
    });
    await r.cleanup();
  });

  it('opens the tone picker', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    expect(await screen.findByText('Phone default (Morning Glory)')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alarm-tone'));
    expect(mockRouter.push).toHaveBeenCalledWith('/alarm-tone');
    await r.cleanup();
  });
});
