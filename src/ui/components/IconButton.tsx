import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type ComponentProps } from 'react';
import { Pressable, StyleSheet } from 'react-native';

import { colors, radius, touch } from '../theme/tokens';

export type IconName = ComponentProps<typeof Ionicons>['name'];

export type IconButtonProps = {
  icon: IconName;
  /** Required: icon-only controls must be labelled for screen readers. */
  accessibilityLabel: string;
  onPress: () => void;
  tone?: 'default' | 'accent' | 'danger';
  filled?: boolean;
  disabled?: boolean;
  size?: number;
  testID?: string;
};

export const IconButton = memo(function IconButton({
  icon,
  accessibilityLabel,
  onPress,
  tone = 'default',
  filled = false,
  disabled = false,
  size = 22,
  testID,
}: IconButtonProps) {
  const color = tone === 'accent' ? colors.accent : tone === 'danger' ? colors.danger : colors.text;
  return (
    <Pressable
      testID={testID}
      role="button"
      aria-label={accessibilityLabel}
      aria-disabled={disabled}
      disabled={disabled}
      onPress={onPress}
      hitSlop={4}
      style={({ pressed }) => [
        styles.base,
        filled && styles.filled,
        pressed && styles.pressed,
        disabled && styles.disabled,
      ]}
    >
      <Ionicons name={icon} size={size} color={color} />
    </Pressable>
  );
});

const styles = StyleSheet.create({
  base: {
    width: touch.min,
    height: touch.min,
    borderRadius: radius.md,
    alignItems: 'center',
    justifyContent: 'center',
  },
  filled: { backgroundColor: colors.surface2 },
  pressed: { opacity: 0.7 },
  disabled: { opacity: 0.35 },
});
