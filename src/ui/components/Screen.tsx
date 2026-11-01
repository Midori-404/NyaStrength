import { router } from 'expo-router';
import { useRef, type ComponentRef, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { SafeAreaView, type Edge } from 'react-native-safe-area-context';

import { colors, spacing } from '../theme/tokens';
import { useKeyboardInset, useRevealFocusedInput } from '../hooks/keyboardInset';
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
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const scrollRef = useRef<ComponentRef<typeof ScrollView>>(null);
  const offset = useRef(0);
  const keyboard = useKeyboardInset(rootRef);
  useRevealFocusedInput(keyboard.keyboardTop, (delta) =>
    scrollRef.current?.scrollTo({ y: offset.current + delta, animated: true }),
  );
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
    // The outer view keeps its size; the keyboard inset is padding inside it, so the content
    // and footer end above the keyboard and the focused field can be scrolled into view.
    <View ref={rootRef} style={[styles.root, { paddingBottom: keyboard.inset }]}>
      <SafeAreaView style={styles.fill} edges={edges} testID={testID}>
        {compact}
        {scroll ? (
          <ScrollView
            ref={scrollRef}
            contentContainerStyle={styles.content}
            keyboardShouldPersistTaps="handled"
            contentInsetAdjustmentBehavior="automatic"
            onScroll={(e) => {
              offset.current = e.nativeEvent.contentOffset.y;
            }}
            scrollEventThrottle={32}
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
    </View>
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
