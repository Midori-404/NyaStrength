import { format } from 'date-fns';
import { useState } from 'react';

import { useRepositories } from '@/data/RepositoryProvider';
import { parseBackup } from '@/data/repositories/dataRepository';
import { useUnitSystem } from '@/data/queries/profile';
import { useAccount } from '@/features/boot/ServicesProvider';
import { pickTextFile, shareTextFile } from '@/services/files';
import { Card, ListRow, dialogs, toast } from '@/ui';

/** Today's date for file names (called from event handlers only). */
const stamp = () => format(Date.now(), 'yyyy-MM-dd');

const plural = (n: number, one: string) => `${n} ${one}${n === 1 ? '' : 's'}`;

/** Profile → Data: CSV exports, full JSON backup, restore. */
export function DataCard() {
  const repos = useRepositories();
  const unit = useUnitSystem();
  const signedIn = useAccount((s) => Boolean(s.user));
  const [busy, setBusy] = useState<string | null>(null);

  const run = (key: string, task: () => Promise<void>) => async () => {
    if (busy) return;
    setBusy(key);
    try {
      await task();
    } catch (error) {
      toast.error(error);
    } finally {
      setBusy(null);
    }
  };

  const exportWorkouts = run('workouts', async () => {
    const csv = await repos.data.workoutsCsv(unit);
    await shareTextFile(
      `nyastrength-workouts-${stamp()}.csv`,
      'text/csv',
      csv,
      'public.comma-separated-values-text',
    );
  });
  const exportMeasurements = run('measurements', async () => {
    const csv = await repos.data.measurementsCsv(unit);
    await shareTextFile(
      `nyastrength-measurements-${stamp()}.csv`,
      'text/csv',
      csv,
      'public.comma-separated-values-text',
    );
  });
  const backup = run('backup', async () => {
    const data = await repos.data.exportBackup();
    await shareTextFile(
      `nyastrength-backup-${stamp()}.json`,
      'application/json',
      JSON.stringify(data),
      'public.json',
    );
  });
  const restore = run('restore', async () => {
    const text = await pickTextFile();
    if (text === null) return;
    const file = parseBackup(text);
    const s = repos.data.summarise(file);
    const ok = await dialogs.confirm({
      title: 'Replace all data on this device?',
      message:
        `This backup from ${format(new Date(file.exportedAt), 'd MMMM yyyy, HH:mm')} contains ` +
        `${plural(s.workouts, 'workout')}, ${plural(s.routines, 'routine')}, ` +
        `${plural(s.customExercises, 'custom exercise')} and ${plural(s.measurements, 'measurement')}. ` +
        'Everything currently on this device is replaced.' +
        (signedIn
          ? ' The restored data is then synced to your account; changes made in your account after this backup was taken are kept.'
          : ''),
      confirmLabel: 'Replace and restore',
      destructive: true,
    });
    if (!ok) return;
    const restored = await repos.data.restoreBackup(file);
    toast.show(`Restored ${plural(restored.workouts, 'workout')}`);
  });

  return (
    <Card padded={false} testID="data-card">
      <ListRow
        title="Export workouts (CSV)"
        subtitle={busy === 'workouts' ? 'Preparing…' : 'Every set, for spreadsheets'}
        onPress={() => void exportWorkouts()}
        testID="export-workouts"
      />
      <ListRow
        title="Export measurements (CSV)"
        subtitle={busy === 'measurements' ? 'Preparing…' : 'Body weight and other measurements'}
        onPress={() => void exportMeasurements()}
        testID="export-measurements"
      />
      <ListRow
        title="Back up everything (JSON)"
        subtitle={busy === 'backup' ? 'Preparing…' : 'A complete copy you can restore later'}
        onPress={() => void backup()}
        testID="export-backup"
      />
      <ListRow
        title="Restore from backup"
        subtitle={
          busy === 'restore' ? 'Restoring…' : 'Replace this device’s data with a backup file'
        }
        onPress={() => void restore()}
        divider={false}
        testID="restore-backup"
      />
    </Card>
  );
}
