import { useEffect, useRef, useState, type ComponentRef, type ReactNode } from 'react';
import { Animated, BackHandler, Modal, Pressable, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { useKeyboardInset } from '../hooks/keyboardInset';
import { useReduceMotion } from '../hooks/useReduceMotion';
import { colors, radius, spacing } from '../theme/tokens';
import { Text } from './Text';

export type SheetProps = {
  visible: boolean;
  onClose: () => void;
  title?: string;
  children: ReactNode;
  testID?: string;
  /**
   * 'modal' (default): a native modal window. 'overlay': drawn inside the app's own window,
   * absolutely positioned — used for dialogs that contain text fields, because on Android the
   * keyboard is only reported for the app window, so a modal window can't move above it.
   * An overlay must be rendered by a full-screen host (the root OverlayHost).
   */
  presentation?: 'modal' | 'overlay';
};

function SheetBody({
  onClose,
  title,
  children,
  testID,
}: Omit<SheetProps, 'visible' | 'presentation'>) {
  const insets = useSafeAreaInsets();
  const rootRef = useRef<ComponentRef<typeof View>>(null);
  const keyboard = useKeyboardInset(rootRef);
  // With the keyboard open the sheet sits right on top of it (the measured overlap already
  // includes any navigation bar below the keyboard); otherwise above the home indicator.
  const bottom =
    keyboard.inset > 0 ? keyboard.inset + spacing.sm : Math.max(insets.bottom, spacing.lg);
  return (
    <View ref={rootRef} style={styles.root}>
      <Pressable style={styles.backdrop} onPress={onClose} aria-label="Close" role="button" />
      <View
        testID={testID}
        style={[
          styles.sheet,
          { paddingBottom: bottom, maxHeight: keyboard.inset > 0 ? '75%' : '90%' },
        ]}
        role="dialog"
        aria-modal
        aria-label={title}
      >
        <View style={styles.handle} />
        {title ? (
          <Text variant="title" style={styles.title}>
            {title}
          </Text>
        ) : null}
        {children}
      </View>
    </View>
  );
}

function OverlaySheet(props: Omit<SheetProps, 'visible' | 'presentation'>) {
  const { onClose } = props;
  const reduceMotion = useReduceMotion();
  const [slide] = useState(() => new Animated.Value(0));
  useEffect(() => {
    if (reduceMotion) slide.setValue(1);
    else Animated.timing(slide, { toValue: 1, duration: 180, useNativeDriver: true }).start();
  }, [slide, reduceMotion]);
  // The Android back button closes the dialog (a native modal does this by itself).
  useEffect(() => {
    const sub = BackHandler.addEventListener('hardwareBackPress', () => {
      onClose();
      return true;
    });
    return () => sub.remove();
  }, [onClose]);
  return (
    <Animated.View
      style={[
        StyleSheet.absoluteFill,
        styles.overlay,
        {
          transform: [
            { translateY: slide.interpolate({ inputRange: [0, 1], outputRange: [40, 0] }) },
          ],
        },
      ]}
    >
      <SheetBody {...props} />
    </Animated.View>
  );
}

/** Bottom sheet: works identically on iOS, Android and web. */
export function Sheet({ visible, presentation = 'modal', ...props }: SheetProps) {
  const reduceMotion = useReduceMotion();
  if (presentation === 'overlay') return visible ? <OverlaySheet {...props} /> : null;
  return (
    <Modal
      visible={visible}
      transparent
      animationType={reduceMotion ? 'none' : 'slide'}
      onRequestClose={props.onClose}
      statusBarTranslucent
      navigationBarTranslucent
    >
      <SheetBody {...props} />
    </Modal>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1, justifyContent: 'flex-end' },
  overlay: { zIndex: 1000, elevation: 1000 },
  backdrop: { ...StyleSheet.absoluteFill, backgroundColor: colors.overlay },
  sheet: {
    backgroundColor: colors.surface,
    borderTopLeftRadius: radius.lg,
    borderTopRightRadius: radius.lg,
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.sm,
    gap: spacing.md,
    maxHeight: '90%',
  },
  handle: {
    alignSelf: 'center',
    width: 36,
    height: 4,
    borderRadius: 2,
    backgroundColor: colors.border,
  },
  title: { paddingTop: spacing.xs },
});
