import { useState, type ReactNode } from 'react';
import { StyleSheet, View, type GestureResponderEvent, type LayoutChangeEvent } from 'react-native';

import { Text } from '../components/Text';
import { colors, radius, spacing } from '../theme/tokens';
import { clampTooltip } from './geometry';

export const TOOLTIP_WIDTH = 132;

/** Measures width and turns touches into an x position (crosshair follows the finger). */
export function ChartFrame({
  height,
  onWidth,
  onTouchX,
  children,
  tooltip,
  accessibilityLabel,
  testID,
}: {
  height: number;
  onWidth: (w: number) => void;
  onTouchX: (x: number | null) => void;
  children: ReactNode;
  tooltip: { x: number; value: string; label: string } | null;
  accessibilityLabel: string;
  testID?: string;
}) {
  const [width, setWidth] = useState(0);
  const handle = (e: GestureResponderEvent) => onTouchX(e.nativeEvent.locationX);
  return (
    <View
      style={{ height }}
      onLayout={(e: LayoutChangeEvent) => {
        const w = Math.round(e.nativeEvent.layout.width);
        setWidth(w);
        onWidth(w);
      }}
      onStartShouldSetResponder={() => true}
      onMoveShouldSetResponder={() => true}
      onResponderGrant={handle}
      onResponderMove={handle}
      // Let a vertical scroll take over the gesture.
      onResponderTerminationRequest={() => true}
      accessible
      role="img"
      aria-label={accessibilityLabel}
      testID={testID}
    >
      {children}
      {tooltip && width > 0 ? (
        <View
          pointerEvents="none"
          style={[styles.tooltip, { left: clampTooltip(tooltip.x, TOOLTIP_WIDTH, width) }]}
          testID={testID ? `${testID}-tooltip` : undefined}
        >
          <Text variant="label" numeric>
            {tooltip.value}
          </Text>
          <Text variant="caption" tone="secondary">
            {tooltip.label}
          </Text>
        </View>
      ) : null}
    </View>
  );
}

const styles = StyleSheet.create({
  tooltip: {
    position: 'absolute',
    top: 0,
    width: TOOLTIP_WIDTH,
    backgroundColor: colors.surface2,
    borderRadius: radius.sm,
    borderWidth: StyleSheet.hairlineWidth,
    borderColor: colors.border,
    paddingHorizontal: spacing.sm,
    paddingVertical: spacing.xs,
  },
});
