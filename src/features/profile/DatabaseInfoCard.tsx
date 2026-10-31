import { useDatabaseInfo } from '@/data/queries/diagnostics';
import { Card, ListRow, Text } from '@/ui';

/** Shows that the on-device database migrated and seeded correctly. */
export function DatabaseInfoCard() {
  const info = useDatabaseInfo();
  if (info.error) {
    return (
      <Card>
        <Text tone="danger">Database check failed: {String(info.error)}</Text>
      </Card>
    );
  }
  const data = info.data;
  return (
    <Card padded={false}>
      <ListRow title="Storage" value="On this device" />
      <ListRow title="Schema migrations" value={data ? String(data.migrationsApplied) : '…'} />
      <ListRow title="Built-in exercises" value={data ? String(data.builtinExercises) : '…'} />
      <ListRow
        title="Custom exercises"
        value={data ? String(data.customExercises) : '…'}
        divider={false}
      />
    </Card>
  );
}
