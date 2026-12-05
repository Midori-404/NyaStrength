import { format, startOfMonth } from 'date-fns';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useToday } from '@/lib/hooks/useToday';
import {
  SHOWN_RANGE_KEYS,
  RANGE_LABELS,
  customRange,
  type DateRange,
  type RangeKey,
} from '@/core/analytics/analytics';
import { spacing } from '../theme/tokens';
import { Button } from './Button';
import { Chip } from './Chip';
import { MonthCalendar } from './MonthCalendar';
import { Sheet } from './Sheet';
import { Text } from './Text';

export type RangeValue = { key: RangeKey; custom: DateRange | null };

/** One row of date-range presets; "Custom" opens a calendar to pick a start and end day. */
export function RangeFilter({
  value,
  onChange,
  weekStartsOn,
}: {
  value: RangeValue;
  onChange: (value: RangeValue) => void;
  weekStartsOn: 0 | 1 | 6;
}) {
  const today = useToday();
  const [open, setOpen] = useState(false);
  const [month, setMonth] = useState(() => startOfMonth(today).getTime());
  const [start, setStart] = useState<number | null>(null);
  const [end, setEnd] = useState<number | null>(null);

  const pick = (date: number) => {
    if (start === null || end !== null) {
      setStart(date);
      setEnd(null);
    } else {
      setEnd(date);
    }
  };
  const draft = start !== null ? customRange(start, end ?? start) : null;

  return (
    <View>
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.row}
      >
        {SHOWN_RANGE_KEYS.map((k) => (
          <Chip
            key={k}
            label={
              k === 'custom' && value.key === 'custom' && value.custom
                ? `${format(value.custom.from, 'd MMM')} – ${format(value.custom.to, 'd MMM')}`
                : RANGE_LABELS[k]
            }
            selected={value.key === k}
            onPress={() => (k === 'custom' ? setOpen(true) : onChange({ key: k, custom: null }))}
            testID={`range-${k}`}
          />
        ))}
      </ScrollView>
      <Sheet visible={open} onClose={() => setOpen(false)} title="Custom range">
        <Text variant="bodySmall" tone="secondary">
          {start === null
            ? 'Tap the first day.'
            : end === null
              ? 'Now tap the last day.'
              : `${format(draft!.from, 'd MMM yyyy')} – ${format(draft!.to, 'd MMM yyyy')}`}
        </Text>
        <MonthCalendar
          month={month}
          onMonthChange={setMonth}
          weekStartsOn={weekStartsOn}
          range={draft}
          onSelectDay={pick}
          maxDate={today}
        />
        <Button
          label="Apply"
          disabled={start === null}
          onPress={() => {
            if (draft) onChange({ key: 'custom', custom: draft });
            setOpen(false);
          }}
          testID="range-apply"
        />
      </Sheet>
    </View>
  );
}

const styles = StyleSheet.create({ row: { gap: spacing.sm } });
