import { Pressable, StyleSheet, View } from 'react-native';

import { colors, radius, spacing, touch } from '../theme/tokens';
import { Text } from './Text';

export type Segment<T extends string> = { value: T; label: string };

export type SegmentedControlProps<T extends string> = {
  segments: readonly Segment<T>[];
  value: T;
  onChange: (value: T) => void;
  accessibilityLabel: string;
  disabled?: boolean;
  testID?: string;
};

export function SegmentedControl<T extends string>({
  segments,
  value,
  onChange,
  accessibilityLabel,
  disabled = false,
  testID,
}: SegmentedControlProps<T>) {
  return (
    <View
      testID={testID}
      role="radiogroup"
      aria-label={accessibilityLabel}
      style={[styles.container, disabled && styles.disabled]}
    >
      {segments.map((segment) => {
        const selected = segment.value === value;
        return (
          <Pressable
            key={segment.value}
            testID={testID ? `${testID}-${segment.value}` : undefined}
            role="radio"
            aria-checked={selected}
            aria-disabled={disabled}
            aria-label={segment.label}
            disabled={disabled}
            onPress={() => {
              if (!selected) onChange(segment.value);
            }}
            style={[styles.segment, selected && styles.selected]}
          >
            <Text variant="label" tone={selected ? 'onAccent' : 'secondary'}>
              {segment.label}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  container: {
    flexDirection: 'row',
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    padding: spacing.xs,
    gap: spacing.xs,
  },
  segment: {
    flex: 1,
    minHeight: touch.min - spacing.sm,
    borderRadius: radius.sm,
    alignItems: 'center',
    justifyContent: 'center',
  },
  selected: { backgroundColor: colors.accent },
  disabled: { opacity: 0.4 },
});
