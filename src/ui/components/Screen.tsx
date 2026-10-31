import { router } from 'expo-router';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '../theme/tokens';
import { IconButton } from './IconButton';
import { Text } from './Text';

export type ScreenProps = {
  title?: string;
  subtitle?: string;
  /** Right side of the large title row (e.g. a sync badge or icon button). */
  headerRight?: ReactNode;
  children: ReactNode;
  scroll?: boolean;
  edges?: Edge[];
  /** Stack screens: show a back button and a compact title. A function overrides router.back. */
  back?: boolean | (() => void);
  /** Pinned below the scroll area (e.g. a primary action bar). */
  footer?: ReactNode;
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
  back,
  footer,
  testID,
}: ScreenProps) {
  const compact = back ? (
    <View style={styles.compactHeader}>
      <IconButton
        icon="chevron-back"
        accessibilityLabel="Back"
        onPress={typeof back === 'function' ? back : () => router.back()}
      />
      <Text variant="title" role="heading" numberOfLines={1} style={styles.compactTitle}>
        {title}
      </Text>
      {headerRight}
    </View>
  ) : null;
  const header = back ? null : title ? (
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
      {compact}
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
      {footer}
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, backgroundColor: colors.bg },
  fill: { flex: 1 },
  content: {
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.md,
    paddingBottom: spacing.xxl,
    gap: spacing.lg,
  },
  header: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingTop: spacing.lg,
    gap: spacing.md,
  },
  headerTexts: { flex: 1, gap: spacing.xs },
  compactHeader: {
    flexDirection: 'row',
    alignItems: 'center',
    paddingHorizontal: spacing.xs,
    paddingVertical: spacing.xs,
    gap: spacing.xs,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  compactTitle: { flex: 1 },
});
