import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '../theme/tokens';
import { Text } from './Text';

export type ScreenProps = {
  title?: string;
  subtitle?: string;
  /** Right side of the large title row (e.g. a sync badge or icon button). */
  headerRight?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  testID?: string;
};

/** Standard screen container: background, safe areas, large title, consistent gutters. */
export function Screen({
  title,
  subtitle,
  headerRight,
  children,
  scroll = true,
  edges = ['top'],
  testID,
}: ScreenProps) {
  const header = title ? (
    <View style={styles.header}>
      <View style={styles.headerTexts}>
        <Text variant="display" role="heading">
          {title}
        </Text>
        {subtitle ? (
          <Text variant="bodySmall" tone="secondary">
            {subtitle}
          </Text>
        ) : null}
      </View>
      {headerRight}
    </View>
  ) : null;

  return (
    <SafeAreaView style={styles.root} edges={edges} testID={testID}>
      {scroll ? (
        <ScrollView
          contentContainerStyle={styles.content}
          keyboardShouldPersistTaps="handled"
          contentInsetAdjustmentBehavior="automatic"
        >
          {header}
          {children}
        </ScrollView>
      ) : (
        <View style={[styles.content, styles.fill]}>
          {header}
          {children}
        </View>
      )}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  content: { paddingHorizontal: spacing.lg, paddingBottom: spacing.xxl, gap: spacing.lg },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  headerTexts: { flex: 1, gap: spacing.xs },
});
