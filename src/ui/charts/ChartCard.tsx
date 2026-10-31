import { useState, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Card } from '../components/Card';
import { IconButton } from '../components/IconButton';
import { Text } from '../components/Text';
import { colors, spacing } from '../theme/tokens';

export type TableRow = { label: string; value: string };

/**
 * Chart container: title, headline value, the chart, and a table view of the same data
 * (so no value is reachable only by touching the chart). Shows a message when data is thin.
 */
export function ChartCard({
  title,
  headline,
  children,
  rows,
  empty,
  emptyMessage = 'Not enough data in this period yet.',
  testID,
}: {
  title: string;
  headline?: string;
  children: ReactNode;
  rows: TableRow[];
  empty?: boolean;
  emptyMessage?: string;
  testID?: string;
}) {
  const [table, setTable] = useState(false);
  return (
    <Card testID={testID}>
      <View style={styles.header}>
        <View style={styles.flex}>
          <Text variant="label">{title}</Text>
          {headline ? (
            <Text variant="heading" style={styles.headline}>
              {headline}
            </Text>
          ) : null}
        </View>
        {!empty ? (
          <IconButton
            icon={table ? 'stats-chart-outline' : 'list-outline'}
            accessibilityLabel={table ? `Show ${title} as a chart` : `Show ${title} as a table`}
            onPress={() => setTable((v) => !v)}
          />
        ) : null}
      </View>
      {empty ? (
        <Text variant="bodySmall" tone="tertiary" style={styles.empty}>
          {emptyMessage}
        </Text>
      ) : table ? (
        <View style={styles.table} role="list">
          {[...rows].reverse().map((r, i) => (
            <View key={`${r.label}-${i}`} style={styles.row} role="listitem">
              <Text variant="bodySmall" tone="secondary">
                {r.label}
              </Text>
              <Text variant="bodySmall" numeric>
                {r.value}
              </Text>
            </View>
          ))}
        </View>
      ) : (
        children
      )}
    </Card>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'flex-start', marginBottom: spacing.sm },
  flex: { flex: 1, gap: 2 },
  headline: { fontVariant: [] },
  empty: { paddingVertical: spacing.xl, textAlign: 'center' },
  table: { maxHeight: 320 },
  row: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingVertical: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
});
