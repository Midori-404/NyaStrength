/**
 * Alarm settings screen with a stand-in for the native Android module.
 */
import { act, fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';

import AlarmSettingsScreen from '@/app/alarm';
import { ALARM_SETTINGS_KEY } from '@/data/queries/alarm';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
// Created inside the factory (jest.mock is hoisted above declarations), read back below.
jest.mock('../../../modules/nya-alarm', () => {
  const state = { ringing: false };
  return {
    NyaAlarm: {
      state,
      getCapabilitiesAsync: jest.fn(async () => ({
        hasVibrator: true,
        hasAmplitudeControl: true,
        alarmVolume: 5,
        alarmVolumeMax: 7,
        defaultToneTitle: 'Morning Glory',
        isRinging: state.ringing,
      })),
      startRingingAsync: jest.fn(async () => {
        state.ringing = true;
      }),
      stopRingingAsync: jest.fn(async () => {
        state.ringing = false;
      }),
      isRinging: () => state.ringing,
    },
  };
});
type FakeNative = {
  state: { ringing: boolean };
  startRingingAsync: jest.Mock;
  stopRingingAsync: jest.Mock;
};
const mockNative = (jest.requireMock('../../../modules/nya-alarm') as { NyaAlarm: FakeNative })
  .NyaAlarm;
jest.setTimeout(60_000);

afterEach(() => {
  jest.clearAllMocks();
  mockNative.state.ringing = false;
});

describe('Alarm sound & vibration', () => {
  it("shows the phone's alarm tone, volume and vibration support", async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    expect(await screen.findByText('Morning Glory')).toBeTruthy();
    expect(screen.getByText('5 of 7')).toBeTruthy();
    expect(screen.getByText('Strongest setting, repeating')).toBeTruthy();
    await r.cleanup();
  });

  it('saves the choices and tests the alarm with them; Stop stops it', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
    await screen.findByText('Morning Glory');
    await fireEvent(screen.getByTestId('alarm-vibrate'), 'valueChange', false);
    await fireEvent.press(screen.getByLabelText('75%'));
    await waitFor(async () =>
      expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toEqual({
        vibrate: false,
        volumePercent: 75,
      }),
    );

    await fireEvent.press(screen.getByTestId('alarm-test'));
    expect(mockNative.startRingingAsync).toHaveBeenCalledWith({
      toneUri: null,
      vibrate: false,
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
    await screen.findByText('Morning Glory');
    await fireEvent.press(screen.getByTestId('alarm-test'));
    await screen.findByTestId('alarm-stop');
    // The native timeout stops it.
    mockNative.state.ringing = false;
    await act(async () => {
      await new Promise((res) => setTimeout(res, 700));
    });
    expect(screen.getByTestId('alarm-test')).toBeTruthy();

    await fireEvent.press(screen.getByTestId('alarm-test'));
    mockNative.stopRingingAsync.mockClear();
    await r.cleanup();
    expect(mockNative.stopRingingAsync).toHaveBeenCalled();
  });
});
