import { memo } from 'react';
import { Text as RNText, type TextProps as RNTextProps, type TextStyle } from 'react-native';

import { colors, typography, type TypographyVariant } from '../theme/tokens';

export type TextTone =
  'primary' | 'secondary' | 'tertiary' | 'accent' | 'danger' | 'onAccent' | 'gold';

const toneColor: Record<TextTone, string> = {
  primary: colors.text,
  secondary: colors.textSecondary,
  tertiary: colors.textTertiary,
  accent: colors.accent,
  danger: colors.danger,
  onAccent: colors.onAccent,
  gold: colors.prGold,
};

export type TextProps = RNTextProps & {
  variant?: TypographyVariant;
  tone?: TextTone;
  /** Tabular figures so numbers don't jitter as they change (timers, weights). */
  numeric?: boolean;
  align?: TextStyle['textAlign'];
};

export const Text = memo(function Text({
  variant = 'body',
  tone = 'primary',
  numeric = false,
  align,
  style,
  ...rest
}: TextProps) {
  return (
    <RNText
      {...rest}
      // Respect large system text, within limits that keep layouts intact (callers can
      // tighten it for dense numeric UI).
      maxFontSizeMultiplier={rest.maxFontSizeMultiplier ?? 1.6}
      style={[
        typography[variant],
        { color: toneColor[tone] },
        numeric && { fontVariant: ['tabular-nums'] },
        align && { textAlign: align },
        style,
      ]}
    />
  );
});
