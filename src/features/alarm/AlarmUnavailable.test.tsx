/**
 * Without the native module (Expo Go, iPhone for now, web) the screen explains instead.
 */
import { screen } from '@testing-library/react-native';

import AlarmSettingsScreen from '@/app/alarm';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
}));
jest.setTimeout(60_000);

it('explains that alarm-style alerts need the Android app', async () => {
  const t = await createTestServices();
  const r = await renderWithApp(<AlarmSettingsScreen />, t.services);
  expect(await screen.findByTestId('alarm-unavailable')).toBeTruthy();
  expect(screen.getByText('Needs the NyaStrength Android app')).toBeTruthy();
  expect(screen.queryByTestId('alarm-test')).toBeNull();
  await r.cleanup();
});
