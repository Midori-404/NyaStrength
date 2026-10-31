import { memo } from 'react';
import { StyleSheet, View } from 'react-native';

import { colors, radius, spacing } from '../theme/tokens';
import { Text } from './Text';

export type TagTone = 'neutral' | 'accent' | 'danger' | 'gold';

const backgrounds: Record<TagTone, string> = {
  neutral: colors.surface2,
  accent: colors.accentMuted,
  danger: colors.dangerMuted,
  gold: 'rgba(242, 193, 78, 0.14)',
};

export const Tag = memo(function Tag({
  label,
  tone = 'neutral',
}: {
  label: string;
  tone?: TagTone;
}) {
  return (
    <View style={[styles.tag, { backgroundColor: backgrounds[tone] }]}>
      <Text
        variant="caption"
        tone={
          tone === 'accent'
            ? 'accent'
            : tone === 'danger'
              ? 'danger'
              : tone === 'gold'
                ? 'gold'
                : 'secondary'
        }
      >
        {label}
      </Text>
    </View>
  );
});

const styles = StyleSheet.create({
  tag: {
    borderRadius: radius.pill,
    paddingHorizontal: spacing.sm,
    paddingVertical: 2,
    alignSelf: 'flex-start',
  },
});
