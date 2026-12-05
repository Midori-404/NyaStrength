/**
 * Alarm tone picker with a stand-in for the native Android module.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';
import { z } from 'zod';

import AlarmToneScreen from '@/app/alarm/sound';
import { ALARM_SETTINGS_KEY } from '@/core/alarm/alarmSettings';
import type { FakeAlarm } from '../../../tests/helpers/fakeAlarm';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.mock('../../../modules/nya-alarm', () => {
  // eslint-disable-next-line @typescript-eslint/no-require-imports -- jest.mock factories can't use imports
  const fake = require('../../../tests/helpers/fakeAlarm').createFakeAlarm();
  return { NyaAlarm: fake.native, __fake: fake };
});
const fake = (jest.requireMock('../../../modules/nya-alarm') as { __fake: FakeAlarm }).__fake;
jest.setTimeout(60_000);

afterEach(() => fake.reset());

describe('Alarm tone', () => {
  it('lists alarm sounds and ringtones; tapping one chooses and previews it', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<AlarmToneScreen />, t.services);
    expect(await screen.findByTestId('tone-Argon')).toBeTruthy();
    expect(screen.getByText('ALARM SOUNDS')).toBeTruthy();
    expect(screen.getByText('RINGTONES')).toBeTruthy();
    expect(screen.getByText('Morning Glory')).toBeTruthy(); // the phone default's name

    await fireEvent.press(screen.getByTestId('tone-Helium'));
    await waitFor(async () =>
      expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toMatchObject({
        tone: { uri: 'content://media/internal/audio/2', title: 'Helium' },
      }),
    );
    expect(fake.native.startRingingAsync).toHaveBeenCalledWith(
      expect.objectContaining({ toneUri: 'content://media/internal/audio/2', vibrate: false }),
    );

    // Tapping the playing tone again stops the preview.
    await fireEvent.press(screen.getByTestId('tone-Helium'));
    expect(fake.native.stopRingingAsync).toHaveBeenCalled();

    // Back to the phone default.
    await fireEvent.press(screen.getByTestId('tone-default'));
    await waitFor(async () =>
      expect(await t.services.repositories.kv.get(ALARM_SETTINGS_KEY, z.unknown())).toMatchObject({
        tone: null,
      }),
    );
    (fake.native.stopRingingAsync as jest.Mock).mockClear();
    await r.cleanup();
    expect(fake.native.stopRingingAsync).toHaveBeenCalled(); // leaving stops the preview
  });
});
