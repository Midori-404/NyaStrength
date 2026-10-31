import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '../theme/tokens';
import { IconButton } from './IconButton';
import { Text } from './Text';

export type StepperProps = {
  value: number;
  onChange: (value: number) => void;
  step?: number;
  min?: number;
  max?: number;
  format?: (value: number) => string;
  label: string;
  testID?: string;
};

/** − value + control. Clamps to [min, max]. */
export function Stepper({
  value,
  onChange,
  step = 1,
  min = 0,
  max = Number.MAX_SAFE_INTEGER,
  format = String,
  label,
  testID,
}: StepperProps) {
  const set = (v: number) => onChange(Math.min(max, Math.max(min, Math.round(v * 1000) / 1000)));
  return (
    <View style={styles.row} testID={testID}>
      <IconButton
        icon="remove"
        accessibilityLabel={`Decrease ${label}`}
        onPress={() => set(value - step)}
        disabled={value <= min}
        filled
      />
      <Text variant="title" numeric style={styles.value} aria-label={`${label}: ${format(value)}`}>
        {format(value)}
      </Text>
      <IconButton
        icon="add"
        accessibilityLabel={`Increase ${label}`}
        onPress={() => set(value + step)}
        disabled={value >= max}
        filled
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    padding: spacing.xxs,
  },
  value: { minWidth: 64, textAlign: 'center' },
});
