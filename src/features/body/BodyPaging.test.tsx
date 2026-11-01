/**
 * Long measurement histories render a page at a time.
 */
import { fireEvent, screen } from '@testing-library/react-native';

import MetricDetailScreen from '@/app/body/[typeId]';
import { BODY_WEIGHT_TYPE_ID } from '@/db/seed/builtins';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({
    typeId: jest.requireActual('@/db/seed/builtins').BODY_WEIGHT_TYPE_ID,
  }),
}));
jest.setTimeout(60_000);

describe('body measurement history', () => {
  it('shows the newest 30 entries first and loads more on request', async () => {
    const t = await createTestServices();
    const day = 86_400_000;
    const start = Date.now() - 80 * day;
    for (let i = 0; i < 75; i++) {
      await t.services.repositories.body.addEntry(
        BODY_WEIGHT_TYPE_ID,
        80 + i / 10,
        start + i * day,
      );
    }
    const r = await renderWithApp(<MetricDetailScreen />, t.services);
    expect(await screen.findByText('Show 30 more (45 left)')).toBeTruthy();
    // Newest (87.4 kg) first; the oldest (80 kg) not rendered yet.
    expect(screen.getAllByText('87.4 kg').length).toBeGreaterThan(0);
    expect(screen.queryByText('80 kg')).toBeNull();
    await fireEvent.press(screen.getByText('Show 30 more (45 left)'));
    expect(await screen.findByText('Show 15 more (15 left)')).toBeTruthy();
    await fireEvent.press(screen.getByText('Show 15 more (15 left)'));
    expect(screen.queryByTestId('show-more')).toBeNull();
    expect(screen.getAllByText('80 kg').length).toBeGreaterThan(0);
    await r.cleanup();
  });
});
