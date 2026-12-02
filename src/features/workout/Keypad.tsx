import Ionicons from '@expo/vector-icons/Ionicons';
import { memo } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import type { WeightUnit } from '@/core/units/units';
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
  /** Weight entry: the kg | lb switch, and what the value means in the workout's unit. */
  unitSwitch?: {
    unit: WeightUnit;
    onChange: (unit: WeightUnit) => void;
    hint: string | null;
  };
};

const UNITS: WeightUnit[] = ['kg', 'lb'];

/** Two-option switch for the unit of the weight being typed. */
function UnitSwitch({ unit, onChange }: { unit: WeightUnit; onChange: (u: WeightUnit) => void }) {
  return (
    <View style={styles.unitSwitch} role="radiogroup" aria-label="Unit for this weight">
      {UNITS.map((u) => {
        const selected = u === unit;
        return (
          <Pressable
            key={u}
            role="radio"
            aria-checked={selected}
            aria-label={u === 'kg' ? 'Kilograms' : 'Pounds'}
            onPress={() => onChange(u)}
            hitSlop={6}
            style={[styles.unitOption, selected && styles.unitSelected]}
            testID={`keypad-unit-${u}`}
          >
            <Text variant="label" tone={selected ? 'onAccent' : 'secondary'}>
              {u}
            </Text>
          </Pressable>
        );
      })}
    </View>
  );
}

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
        <View style={styles.valueBox}>
          <Text
            variant="heading"
            numeric
            tone={props.value ? 'primary' : 'tertiary'}
            testID="keypad-value"
          >
            {props.value || props.placeholder}
          </Text>
          {props.unitSwitch?.hint ? (
            <Text variant="caption" tone="accent" numeric testID="keypad-conversion">
              {props.unitSwitch.hint}
            </Text>
          ) : null}
        </View>
        {props.unitSwitch ? (
          <UnitSwitch unit={props.unitSwitch.unit} onChange={props.unitSwitch.onChange} />
        ) : null}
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
  valueBox: { flex: 1, gap: 2 },
  unitSwitch: {
    flexDirection: 'row',
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    padding: 2,
  },
  unitOption: {
    minWidth: 44,
    minHeight: 36,
    alignItems: 'center',
    justifyContent: 'center',
    borderRadius: radius.sm - 2,
    paddingHorizontal: spacing.sm,
  },
  unitSelected: { backgroundColor: colors.accent },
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
