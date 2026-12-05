/**
 * Profile → Export & backup, over a real database. The file service (share sheet / picker)
 * is replaced by a recorder.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import DataSettingsScreen from '@/app/settings/data';
import { builtinIds } from '@/lib/deterministicIds';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';
import { seedWorkout } from '../../../tests/helpers/seedWorkouts';

jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => ({}),
}));
jest.mock('@/services/files', () => ({
  shareTextFile: jest.fn(async () => undefined),
  pickTextFile: jest.fn(async () => null),
}));
jest.setTimeout(60_000);
const files = jest.requireMock('@/services/files') as {
  shareTextFile: jest.Mock;
  pickTextFile: jest.Mock;
};
const BENCH = builtinIds.exercise('barbell-bench-press');

afterEach(() => jest.clearAllMocks());

describe('Export & backup', () => {
  it('exports workouts as CSV and everything as a JSON backup', async () => {
    const t = await createTestServices();
    await seedWorkout(t.services.repositories, 'Push', Date.now() - 86_400_000, [
      { exerciseId: BENCH, sets: [[100, 5]] },
    ]);
    const r = await renderWithApp(<DataSettingsScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('export-workouts'));
    await waitFor(() => expect(files.shareTextFile).toHaveBeenCalledTimes(1));
    const [name, mime, csv] = files.shareTextFile.mock.calls[0]!;
    expect(name).toMatch(/^nyastrength-workouts-\d{4}-\d{2}-\d{2}\.csv$/);
    expect(mime).toBe('text/csv');
    expect(csv).toContain(',Push,');
    expect(csv).toContain(',Barbell Bench Press,1,working,100,5,');

    await fireEvent.press(screen.getByTestId('export-backup'));
    await waitFor(() => expect(files.shareTextFile).toHaveBeenCalledTimes(2));
    const [backupName, backupMime, json] = files.shareTextFile.mock.calls[1]!;
    expect(backupName).toMatch(/^nyastrength-backup-.*\.json$/);
    expect(backupMime).toBe('application/json');
    expect(JSON.parse(json).tables.workout_sessions).toHaveLength(1);
    await r.cleanup();
  });

  it('restores a backup after confirmation, replacing this device’s data', async () => {
    const source = await createTestServices();
    await seedWorkout(source.services.repositories, 'From backup', Date.now() - 86_400_000, [
      { exerciseId: BENCH, sets: [[80, 8]] },
    ]);
    const backup = JSON.stringify(await source.services.repositories.data.exportBackup());
    source.services.dispose();

    const t = await createTestServices();
    await seedWorkout(t.services.repositories, 'Will be replaced', Date.now() - 86_400_000, [
      { exerciseId: BENCH, sets: [[60, 5]] },
    ]);
    files.pickTextFile.mockResolvedValueOnce(backup);
    const r = await renderWithApp(<DataSettingsScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('restore-backup'));
    expect(await screen.findByText('Replace all data on this device?')).toBeTruthy();
    expect(
      screen.getByText(/contains 1 workout, 0 routines, 0 custom exercises and 0 measurements/),
    ).toBeTruthy();
    await fireEvent.press(screen.getByTestId('confirm-ok'));
    await waitFor(async () =>
      expect((await t.services.repositories.history.list()).map((h) => h.name)).toEqual([
        'From backup',
      ]),
    );
    expect(await screen.findByText('Restored 1 workout')).toBeTruthy();
    await r.cleanup();
  });

  it('explains when a file is not a backup', async () => {
    const t = await createTestServices();
    files.pickTextFile.mockResolvedValueOnce('{"some":"thing"}');
    const r = await renderWithApp(<DataSettingsScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('restore-backup'));
    expect(await screen.findByText('This file is not a NyaStrength backup.')).toBeTruthy();
    await r.cleanup();
  });
});
