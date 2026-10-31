import { endOfMonth, format, startOfMonth } from 'date-fns';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';

import { dayKey } from '@/core/analytics/analytics';
import { formatDurationLong } from '@/core/session/session';
import { formatVolume, type WeightUnit } from '@/core/units/units';
import { useHistoryBetween } from '@/data/queries/history';
import { useToday } from '@/lib/hooks/useToday';
import { Card, MonthCalendar, StatTile, Text, spacing } from '@/ui';
import { HistoryRow } from './HistoryRow';

export function HistoryCalendar({
  unit,
  weekStartsOn,
}: {
  unit: WeightUnit;
  weekStartsOn: 0 | 1 | 6;
}) {
  const today = useToday();
  const [month, setMonth] = useState(() => startOfMonth(today).getTime());
  const [selected, setSelected] = useState<string | null>(dayKey(today));
  const from = startOfMonth(month).getTime();
  const to = endOfMonth(month).getTime();
  const sessions = useHistoryBetween(from, to);
  const items = useMemo(() => sessions.data ?? [], [sessions.data]);

  // Shade by the day's total volume (one hue, light → dark), relative to this month's busiest day.
  const markers = useMemo(() => {
    const perDay = new Map<string, number>();
    for (const s of items)
      perDay.set(dayKey(s.startedAt), (perDay.get(dayKey(s.startedAt)) ?? 0) + s.totalVolumeKg);
    const max = Math.max(1, ...perDay.values());
    return new Map([...perDay].map(([k, v]) => [k, v / max]));
  }, [items]);

  const dayItems = items.filter((s) => dayKey(s.startedAt) === selected);
  const totalVolume = items.reduce((n, s) => n + s.totalVolumeKg, 0);
  const totalTime = items.reduce((n, s) => n + s.durationMs, 0);

  return (
    <View style={styles.root}>
      <Card>
        <MonthCalendar
          month={month}
          onMonthChange={(m) => {
            setMonth(m);
            setSelected(null);
          }}
          weekStartsOn={weekStartsOn}
          markers={markers}
          selected={selected}
          onSelectDay={(d) => setSelected(dayKey(d))}
          testID="history-calendar"
        />
      </Card>
      <View style={styles.tiles}>
        <StatTile label="Workouts" value={String(items.length)} />
        <StatTile label="Volume" value={formatVolume(totalVolume, unit)} unit={unit} />
        <StatTile label="Time" value={formatDurationLong(totalTime)} />
      </View>
      {selected ? (
        <View>
          <Text variant="caption" tone="tertiary" style={styles.dayTitle}>
            {format(new Date(`${selected}T12:00:00`), 'EEEE d MMMM').toUpperCase()}
          </Text>
          {dayItems.length ? (
            dayItems.map((s) => <HistoryRow key={s.id} item={s} unit={unit} />)
          ) : (
            <Text variant="bodySmall" tone="tertiary" style={styles.dayTitle}>
              No workout on this day.
            </Text>
          )}
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  tiles: { flexDirection: 'row', gap: spacing.sm },
  dayTitle: { paddingHorizontal: spacing.xs, paddingVertical: spacing.sm },
});
