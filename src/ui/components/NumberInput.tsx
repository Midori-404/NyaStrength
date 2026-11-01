import { useState } from 'react';
import { StyleSheet, TextInput } from 'react-native';

import { formatNumber, parseDecimalInput } from '@/core/units/units';
import { colors, radius, spacing, typography } from '../theme/tokens';

/**
 * Compact numeric input for forms (routine targets). Commits on blur; invalid input reverts.
 * Uses the OS keyboard; the live workout uses its own keypad instead.
 */
export function NumberInput({
  value,
  onChange,
  decimals = 0,
  min = 0,
  max = 100000,
  placeholder,
  label,
  width = 56,
  testID,
}: {
  value: number | null;
  onChange: (value: number | null) => void;
  decimals?: number;
  min?: number;
  max?: number;
  placeholder?: string;
  label: string;
  /** Fixed width, or 'fill' to take the space its (flex) parent gives it. */
  width?: number | 'fill';
  testID?: string;
}) {
  const format = (v: number | null) => (v === null ? '' : formatNumber(v, decimals));
  // While editing, show the typed text; otherwise always show the stored value.
  const [editing, setEditing] = useState<string | null>(null);
  const text = editing ?? format(value);
  const setText = (t: string) => setEditing(t);

  const commit = () => {
    setEditing(null);
    if (text.trim() === '') {
      if (value !== null) onChange(null);
      return;
    }
    const parsed = parseDecimalInput(text);
    if (
      !parsed.ok ||
      parsed.value < min ||
      parsed.value > max ||
      (decimals === 0 && !Number.isInteger(parsed.value))
    ) {
      return; // invalid input: revert to the stored value
    }
    if (parsed.value !== value) onChange(parsed.value);
  };

  return (
    <TextInput
      testID={testID}
      aria-label={label}
      value={text}
      onChangeText={setText}
      onFocus={() => setEditing(format(value))}
      onBlur={commit}
      onSubmitEditing={commit}
      keyboardType={decimals > 0 ? 'decimal-pad' : 'number-pad'}
      placeholder={placeholder}
      placeholderTextColor={colors.textTertiary}
      selectTextOnFocus
      maxFontSizeMultiplier={1.3}
      returnKeyType="done"
      style={[styles.input, width === 'fill' ? styles.fill : { width }]}
    />
  );
}

const styles = StyleSheet.create({
  fill: { flex: 1, minWidth: 0 },
  input: {
    ...typography.body,
    fontVariant: ['tabular-nums'],
    color: colors.text,
    textAlign: 'center',
    height: 40,
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    paddingHorizontal: spacing.xs,
  },
});
