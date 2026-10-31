import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import PlateCalculatorScreen from '@/app/tools/plates';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn() },
  useLocalSearchParams: () => ({}),
}));
jest.setTimeout(30_000);

describe('plate calculator screen', () => {
  it('shows the plates per side for a target', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<PlateCalculatorScreen />, t.services);
    await fireEvent.changeText(await screen.findByTestId('plates-target'), '100');
    expect(await screen.findByText('1 × 25 kg')).toBeTruthy();
    expect(screen.getByText('1 × 15 kg')).toBeTruthy();
    expect(screen.getByLabelText('Each side: 25 kg, 15 kg')).toBeTruthy();
    await r.cleanup();
  });

  it('offers the nearest loadable weights when the target is impossible', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<PlateCalculatorScreen />, t.services);
    await fireEvent.changeText(await screen.findByTestId('plates-target'), '100.3');
    expect(await screen.findByTestId('plates-inexact')).toBeTruthy();
    await fireEvent.press(screen.getByText('100 kg'));
    expect(await screen.findByText('1 × 25 kg')).toBeTruthy();
    await r.cleanup();
  });

  it('saves the plate inventory and bar to the profile and uses it', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<PlateCalculatorScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('plates-edit'));
    // Remove all 25 kg plates.
    for (let i = 0; i < 4; i++)
      await fireEvent.press(screen.getByLabelText('Decrease 25 kg pairs'));
    await fireEvent.press(screen.getByLabelText('15 kg')); // the 15 kg bar chip
    await waitFor(async () => {
      const p = await t.services.repositories.profile.get();
      expect(p.equipment.plates.kg.plates.find((x) => x.weight === 25)?.pairs).toBe(0);
      expect(p.equipment.plates.kg.barWeight).toBe(15);
    });
    await fireEvent.changeText(screen.getByTestId('plates-target'), '95');
    // 40 per side without 25s: 20 + 20
    expect(await screen.findByText('2 × 20 kg')).toBeTruthy();
    await r.cleanup();
  });

  it('rejects targets below the bar', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<PlateCalculatorScreen />, t.services);
    await fireEvent.changeText(await screen.findByTestId('plates-target'), '10');
    expect(await screen.findByText('The bar alone weigh 20 kg.')).toBeTruthy();
    await r.cleanup();
  });
});
