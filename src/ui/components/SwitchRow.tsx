import { StyleSheet, Switch, View } from 'react-native';

import { colors, spacing, touch } from '../theme/tokens';
import { Text } from './Text';

export function SwitchRow({
  title,
  subtitle,
  value,
  onChange,
  disabled,
  divider = true,
  testID,
}: {
  title: string;
  subtitle?: string;
  value: boolean;
  onChange: (value: boolean) => void;
  disabled?: boolean;
  divider?: boolean;
  testID?: string;
}) {
  return (
    <View style={[styles.row, divider && styles.divider]}>
      <View style={styles.texts}>
        <Text>{title}</Text>
        {subtitle ? (
          <Text variant="bodySmall" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      <Switch
        testID={testID}
        value={value}
        onValueChange={onChange}
        disabled={disabled}
        aria-label={title}
        trackColor={{ false: colors.border, true: colors.accent }}
        thumbColor={colors.text}
        ios_backgroundColor={colors.border}
      />
    </View>
  );
}

const styles = StyleSheet.create({
  row: {
    minHeight: touch.min + 8,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
  },
  divider: { borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.border },
  texts: { flex: 1, gap: spacing.xxs },
});
