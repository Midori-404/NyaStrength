import Ionicons from '@expo/vector-icons/Ionicons';
import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, spacing } from '../theme/tokens';
import type { IconName } from './IconButton';
import { Text } from './Text';

export const EmptyState = memo(function EmptyState({
  icon,
  title,
  message,
  action,
  testID,
}: {
  icon: IconName;
  title: string;
  message?: string;
  /** Optional call to action (must perform a real action). */
  action?: ReactNode;
  testID?: string;
}) {
  return (
    <View style={styles.root} testID={testID}>
      <Ionicons name={icon} size={36} color={colors.textTertiary} />
      <Text variant="title" align="center">
        {title}
      </Text>
      {message ? (
        <Text variant="bodySmall" tone="secondary" align="center" style={styles.message}>
          {message}
        </Text>
      ) : null}
      {action}
    </View>
  );
});

const styles = StyleSheet.create({
  root: { alignItems: 'center', paddingVertical: spacing.xxl, gap: spacing.sm },
  message: { maxWidth: 300 },
});
