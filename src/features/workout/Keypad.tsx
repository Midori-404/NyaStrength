import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { Text, colors, radius, spacing } from '@/ui';
import type { Key } from './keypad';

const ROWS: Key[][] = [
  ['1', '2', '3'],
  ['4', '5', '6'],
  ['7', '8', '9'],
  ['.', '0', 'backspace'],
];

export type KeypadProps = {
  title: string;
  value: string;
  placeholder: string;
  allowDecimal: boolean;
  stepLabel: string;
  onKey: (key: Key) => void;
  onStep: (direction: 1 | -1) => void;
  onNext: (() => void) | null;
  onDone: () => void;
  onPlates?: () => void;
};

function KeyButton({
  label,
  onPress,
  disabled,
  children,
  aria,
}: {
  label?: string;
  onPress: () => void;
  disabled?: boolean;
  children?: React.ReactNode;
  aria: string;
}) {
  return (
    <Pressable
      role="button"
      aria-label={aria}
      disabled={disabled}
      onPress={onPress}
      style={({ pressed }) => [
        styles.key,
        pressed && styles.keyPressed,
        disabled && styles.keyDisabled,
      ]}
    >
      {children ?? (
        <Text variant="heading" numeric maxFontSizeMultiplier={1.3}>
          {label}
        </Text>
      )}
    </Pressable>
  );
}

/** Custom numeric keypad: never covers the set list like the OS keyboard does. */
export const Keypad = memo(function Keypad(props: KeypadProps) {
  return (
    <View style={styles.root} testID="keypad">
      <View style={styles.preview}>
        <Text variant="caption" tone="secondary">
          {props.title}
        </Text>
        <Text
          variant="heading"
          numeric
          tone={props.value ? 'primary' : 'tertiary'}
          testID="keypad-value"
        >
          {props.value || props.placeholder}
        </Text>
        {props.onPlates ? (
          <Pressable
            role="button"
            aria-label="Open plate calculator"
            onPress={props.onPlates}
            hitSlop={8}
          >
            <Ionicons name="calculator-outline" size={20} color={colors.textSecondary} />
          </Pressable>
        ) : null}
      </View>
      <View style={styles.body}>
        <View style={styles.grid}>
          {ROWS.map((row, r) => (
            <View key={r} style={styles.row}>
              {row.map((key) =>
                key === 'backspace' ? (
                  <KeyButton key={key} aria="Delete" onPress={() => props.onKey(key)}>
                    <Ionicons name="backspace-outline" size={24} color={colors.text} />
                  </KeyButton>
                ) : (
                  <KeyButton
                    key={key}
                    label={key}
                    aria={key === '.' ? 'Decimal point' : key}
                    disabled={key === '.' && !props.allowDecimal}
                    onPress={() => props.onKey(key)}
                  />
                ),
              )}
            </View>
          ))}
        </View>
        <View style={styles.side}>
          <View style={styles.row}>
            <KeyButton aria={`Decrease by ${props.stepLabel}`} onPress={() => props.onStep(-1)}>
              <Text variant="label">−{props.stepLabel}</Text>
            </KeyButton>
          </View>
          <View style={styles.row}>
            <KeyButton aria={`Increase by ${props.stepLabel}`} onPress={() => props.onStep(1)}>
              <Text variant="label">+{props.stepLabel}</Text>
            </KeyButton>
          </View>
          <View style={styles.row}>
            <KeyButton aria="Next field" onPress={() => props.onNext?.()} disabled={!props.onNext}>
              <Text variant="label">Next</Text>
            </KeyButton>
          </View>
          <View style={styles.row}>
            <Pressable
              role="button"
              aria-label="Done"
              onPress={props.onDone}
              style={({ pressed }) => [styles.key, styles.done, pressed && styles.keyPressed]}
              testID="keypad-done"
            >
              <Text variant="label" tone="onAccent">
                Done
              </Text>
            </Pressable>
          </View>
        </View>
      </View>
    </View>
  );
});

const styles = StyleSheet.create({
  root: {
    backgroundColor: colors.surface,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingTop: spacing.sm,
    paddingBottom: spacing.sm,
    gap: spacing.sm,
  },
  preview: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    paddingHorizontal: spacing.sm,
  },
  body: { flexDirection: 'row', gap: spacing.sm },
  grid: { flex: 3, gap: spacing.xs },
  side: { flex: 1, gap: spacing.xs },
  row: { flexDirection: 'row', gap: spacing.xs },
  key: {
    flex: 1,
    height: 48,
    borderRadius: radius.sm,
    backgroundColor: colors.surface2,
    alignItems: 'center',
    justifyContent: 'center',
  },
  keyPressed: { backgroundColor: colors.border },
  keyDisabled: { opacity: 0.3 },
  done: { backgroundColor: colors.accent },
});
