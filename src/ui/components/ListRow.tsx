import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type ReactNode } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';

import { colors, spacing, touch } from '../theme/tokens';
import { Text } from './Text';

export type ListRowProps = {
  title: string;
  subtitle?: string;
  /** Right-aligned value text, e.g. "kg". */
  value?: string;
  left?: ReactNode;
  right?: ReactNode;
  /** When provided the row is pressable and shows a chevron. */
  onPress?: () => void;
  divider?: boolean;
  testID?: string;
};

export const ListRow = memo(function ListRow({
  title,
  subtitle,
  value,
  left,
  right,
  onPress,
  divider = true,
  testID,
}: ListRowProps) {
  const content = (
    <View style={[styles.row, divider && styles.divider]}>
      {left}
      <View style={styles.texts}>
        <Text variant="body">{title}</Text>
        {subtitle ? (
          <Text variant="bodySmall" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {value ? (
        <Text variant="body" tone="secondary" numeric>
          {value}
        </Text>
      ) : null}
      {right}
      {onPress ? <Ionicons name="chevron-forward" size={18} color={colors.textTertiary} /> : null}
    </View>
  );

  if (!onPress) return <View testID={testID}>{content}</View>;
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={value ? `${title}, ${value}` : title}
      onPress={onPress}
      style={({ pressed }) => pressed && styles.pressed}
    >
      {content}
    </Pressable>
  );
});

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
  pressed: { backgroundColor: colors.surface2 },
});
