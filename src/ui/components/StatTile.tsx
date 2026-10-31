import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '../theme/tokens';
import { Text } from './Text';

/** Compact KPI: label above, big tabular number, optional unit. */
export const StatTile = memo(function StatTile({
  label,
  value,
  unit,
  testID,
}: {
  label: string;
  value: string;
  unit?: string;
  testID?: string;
}) {
  return (
    <View
      style={styles.tile}
      testID={testID}
      accessible
      aria-label={`${label}: ${value}${unit ? ` ${unit}` : ''}`}
    >
      <Text variant="caption" tone="secondary">
        {label}
      </Text>
      <View style={styles.valueRow}>
        <Text variant="heading" numeric>
          {value}
        </Text>
        {unit ? (
          <Text variant="bodySmall" tone="tertiary">
            {unit}
          </Text>
        ) : null}
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  tile: {
    flex: 1,
    backgroundColor: colors.surface,
    borderRadius: radius.md,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    padding: spacing.md,
    gap: spacing.xs,
  },
  valueRow: { flexDirection: 'row', alignItems: 'baseline', gap: spacing.xs },
});
