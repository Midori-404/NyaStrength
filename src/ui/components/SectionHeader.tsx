import { memo, type ReactNode } from 'react';
import { StyleSheet, View } from 'react-native';

import { Text } from './Text';

export const SectionHeader = memo(function SectionHeader({
  title,
  right,
}: {
  title: string;
  right?: ReactNode;
}) {
  return (
    <View style={styles.row}>
      <Text variant="caption" tone="tertiary" role="heading" style={styles.title}>
        {title.toUpperCase()}
      </Text>
      {right}
    </View>
  );
});

const styles = StyleSheet.create({
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  title: { letterSpacing: 0.8 },
});
