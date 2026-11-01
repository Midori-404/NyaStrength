import { StyleSheet, View } from 'react-native';

import { errorMessage } from '@/lib/errors';
import { colors, spacing } from '../theme/tokens';
import { Button } from './Button';
import { Text } from './Text';

/** Full-screen error with the real message and a retry action. */
export function ErrorState({
  title,
  error,
  onRetry,
  secondary,
}: {
  title: string;
  error: unknown;
  onRetry?: () => void;
  /** A second way out, e.g. "Go to Home". */
  secondary?: { label: string; onPress: () => void };
}) {
  return (
    <View style={styles.root} role="alert">
      <Text variant="heading" align="center">
        {title}
      </Text>
      <Text variant="bodySmall" tone="secondary" align="center" selectable>
        {errorMessage(error)}
      </Text>
      {onRetry ? <Button label="Try again" onPress={onRetry} testID="error-retry" /> : null}
      {secondary ? (
        <Button label={secondary.label} variant="ghost" onPress={secondary.onPress} />
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  root: {
    flex: 1,
    backgroundColor: colors.bg,
    alignItems: 'center',
    justifyContent: 'center',
    padding: spacing.xl,
    gap: spacing.md,
  },
});
