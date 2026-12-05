import { useMemo } from 'react';
import { format } from 'date-fns';
import { router, useLocalSearchParams } from 'expo-router';

import { parseDecimalInput } from '@/core/units/units';
import { useRepositories } from '@/data/RepositoryProvider';
import { useMetricEntries, useMetricTypes } from '@/data/queries/history';
import { useProfile, useUnitSystem } from '@/data/queries/profile';
import { METRIC_BOUNDS } from '@/data/repositories/bodyRepository';
import { formatMetric, fromDisplay, metricUnit, toDisplay } from '@/features/body/units';
import {
  Button,
  Card,
  ChartCard,
  EmptyState,
  IconButton,
  LineChart,
  ListRow,
  Screen,
  SectionHeader,
  ShowMoreButton,
  dialogs,
  toast,
  useShowMore,
} from '@/ui';

export default function MetricDetailScreen() {
  const { typeId } = useLocalSearchParams<{ typeId: string }>();
  const repos = useRepositories();
  const unit = useUnitSystem();
  const weekStartsOn = useProfile().data?.weekStartsOn ?? 1;
  const types = useMetricTypes();
  const entries = useMetricEntries(typeId);
  const type = types.data?.find((t) => t.id === typeId);
  const list = useMemo(() => entries.data ?? [], [entries.data]);
  const newestFirst = useMemo(() => [...list].reverse(), [list]);
  const page = useShowMore(newestFirst, 10);
  if (!type) {
    return (
      <Screen title="Measurement" back>
        {types.isSuccess ? (
          <EmptyState icon="alert-circle-outline" title="Measurement not found" />
        ) : null}
      </Screen>
    );
  }
  const u = metricUnit(type.kind, unit);

  const askValue = (initial?: number) =>
    dialogs.prompt({
      title: `${type.name}${u ? ` (${u})` : ''}`,
      keyboardType: 'decimal-pad',
      initialValue:
        initial === undefined
          ? ''
          : String(Math.round(toDisplay(type.kind, initial, unit) * 10) / 10),
      validate: (v) => {
        const p = parseDecimalInput(v);
        if (!p.ok) return p.error;
        const canonical = fromDisplay(type.kind, p.value, unit);
        const b = METRIC_BOUNDS[type.kind];
        return canonical < b.min || canonical > b.max ? 'That value looks out of range' : null;
      },
    });

  const add = async () => {
    const v = await askValue(type.latest?.value);
    if (v === null) return;
    const p = parseDecimalInput(v);
    if (p.ok)
      repos.body.addEntry(type.id, fromDisplay(type.kind, p.value, unit)).catch(toast.error);
  };

  const entryMenu = (id: string, value: number, measuredAt: number) =>
    dialogs.actions({
      title: `${formatMetric(type.kind, value, unit)} · ${format(measuredAt, 'd MMM yyyy')}`,
      actions: [
        {
          label: 'Edit value',
          icon: 'create-outline',
          onPress: async () => {
            const v = await askValue(value);
            const p = v === null ? null : parseDecimalInput(v);
            if (p?.ok)
              repos.body
                .updateEntry(id, fromDisplay(type.kind, p.value, unit), measuredAt)
                .catch(toast.error);
          },
        },
        {
          label: 'Change date',
          icon: 'calendar-outline',
          onPress: async () => {
            const d = await dialogs.dateTime({
              title: 'When was this measured?',
              initial: measuredAt,
              max: Date.now(),
              weekStartsOn,
            });
            if (d !== null) repos.body.updateEntry(id, value, d).catch(toast.error);
          },
        },
        {
          label: 'Delete',
          icon: 'trash-outline',
          destructive: true,
          onPress: () => repos.body.deleteEntry(id).catch(toast.error),
        },
      ],
    });

  return (
    <Screen
      title={type.name}
      back
      testID="metric-detail"
      headerRight={
        !type.isBuiltin ? (
          <IconButton
            icon="trash-outline"
            accessibilityLabel={`Delete ${type.name}`}
            onPress={async () => {
              const ok = await dialogs.confirm({
                title: `Delete ${type.name}?`,
                message: 'All its measurements are deleted too.',
                confirmLabel: 'Delete',
                destructive: true,
              });
              if (ok) {
                await repos.body.deleteType(type.id).catch(toast.error);
                router.back();
              }
            }}
          />
        ) : undefined
      }
    >
      <Button
        label={`Log ${type.name.toLowerCase()}`}
        onPress={() => void add()}
        testID="metric-add"
      />
      <ChartCard
        title={type.name}
        headline={type.latest ? formatMetric(type.kind, type.latest.value, unit) : undefined}
        empty={list.length < 2}
        emptyMessage="Log at least two measurements to see a trend."
        rows={list.map((e) => ({
          label: format(e.measuredAt, 'd MMM yyyy'),
          value: formatMetric(type.kind, e.value, unit),
        }))}
      >
        <LineChart
          title={type.name}
          data={list.map((e) => ({ x: e.measuredAt, y: toDisplay(type.kind, e.value, unit) }))}
          formatValue={(v) =>
            u === '%' ? `${Math.round(v * 10) / 10}%` : `${Math.round(v * 10) / 10} ${u}`
          }
          formatX={(x) => format(x, 'd MMM')}
        />
      </ChartCard>
      {list.length ? (
        <>
          <SectionHeader title="Measurements" />
          <Card padded={false}>
            {page.visible.map((e, i, all) => (
              <ListRow
                key={e.id}
                title={formatMetric(type.kind, e.value, unit)}
                subtitle={format(e.measuredAt, 'EEE d MMM yyyy, HH:mm')}
                onPress={() => entryMenu(e.id, e.value, e.measuredAt)}
                divider={i < all.length - 1}
              />
            ))}
          </Card>
          <ShowMoreButton {...page} onPress={page.showMore} />
        </>
      ) : null}
    </Screen>
  );
}
