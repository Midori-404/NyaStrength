import type { ComponentRef, Ref } from 'react';
import { StyleSheet, TextInput, View, type TextInputProps } from 'react-native';

import { colors, radius, spacing, touch, typography } from '../theme/tokens';
import { Text } from './Text';

export type TextFieldProps = Omit<TextInputProps, 'ref'> & {
  label?: string;
  error?: string | null;
  hint?: string;
  ref?: Ref<ComponentRef<typeof TextInput>>;
};

export function TextField({ label, error, hint, style, multiline, ref, ...rest }: TextFieldProps) {
  return (
    <View style={styles.root}>
      {label ? (
        <Text variant="caption" tone="secondary">
          {label}
        </Text>
      ) : null}
      <TextInput
        ref={ref}
        placeholderTextColor={colors.textTertiary}
        selectionColor={colors.accent}
        aria-label={label}
        multiline={multiline}
        maxFontSizeMultiplier={1.6}
        style={[
          styles.input,
          multiline && styles.multiline,
          error ? styles.inputError : null,
          style,
        ]}
        {...rest}
      />
      {error ? (
        <Text variant="caption" tone="danger" role="alert">
          {error}
        </Text>
      ) : hint ? (
        <Text variant="caption" tone="tertiary">
          {hint}
        </Text>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.xs },
  input: {
    ...typography.body,
    color: colors.text,
    minHeight: touch.min,
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.md,
  },
  multiline: { minHeight: 96, paddingVertical: spacing.md, textAlignVertical: 'top' },
  inputError: { borderColor: colors.danger },
});
