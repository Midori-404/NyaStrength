import { format } from 'date-fns';
import { router } from 'expo-router';

import { METRIC_KINDS, type MetricKind } from '@/core/domain/enums';
import { useRepositories } from '@/data/RepositoryProvider';
import { useMetricTypes } from '@/data/queries/history';
import { useUnitSystem } from '@/data/queries/profile';
import { formatMetric, toDisplay } from '@/features/body/units';
import { Button, Card, ListRow, Screen, dialogs, toast } from '@/ui';

const KIND_LABELS: Record<MetricKind, string> = {
  mass: 'Weight',
  length: 'Length (circumference)',
  percent: 'Percentage',
  other: 'Other number',
};

export default function BodyMetricsScreen() {
  const repos = useRepositories();
  const unit = useUnitSystem();
  const types = useMetricTypes();

  const addType = async () => {
    const name = await dialogs.prompt({
      title: 'New measurement',
      placeholder: 'e.g. Calf, Hips, Neck',
      validate: (v) => (v.trim() ? null : 'Enter a name'),
    });
    if (name === null) return;
    dialogs.actions({
      title: `${name.trim()} is measured as…`,
      actions: METRIC_KINDS.map((kind) => ({
        label: KIND_LABELS[kind],
        onPress: () => repos.body.createType({ name, kind }).catch(toast.error),
      })),
    });
  };

  return (
    <Screen title="Body measurements" back testID="body-screen">
      <Card padded={false}>
        {(types.data ?? []).map((t, i, all) => {
          const change =
            t.latest && t.previous
              ? toDisplay(t.kind, t.latest.value, unit) - toDisplay(t.kind, t.previous.value, unit)
              : null;
          return (
            <ListRow
              key={t.id}
              title={t.name}
              subtitle={
                t.latest
                  ? `${format(t.latest.measuredAt, 'd MMM yyyy')}${
                      change !== null && Math.abs(change) >= 0.05
                        ? ` · ${change > 0 ? '+' : '−'}${Math.abs(change).toFixed(1)} since last`
                        : ''
                    }`
                  : 'No measurements yet'
              }
              value={t.latest ? formatMetric(t.kind, t.latest.value, unit) : undefined}
              onPress={() => router.push({ pathname: '/body/[typeId]', params: { typeId: t.id } })}
              divider={i < all.length - 1}
              testID={`metric-${t.name}`}
            />
          );
        })}
      </Card>
      <Button label="Add a custom measurement" variant="secondary" onPress={() => void addType()} />
    </Screen>
  );
}
