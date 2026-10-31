import { ScrollView, StyleSheet, Switch, View } from 'react-native';

import {
  DEFAULT_PROGRESS_LAYOUT,
  PROGRESS_SECTION_INFO,
  isDefaultLayout,
  moveSection,
  toggleSection,
  type ProgressLayout,
} from '@/core/analytics/progressLayout';
import { Button, IconButton, Sheet, Text, colors, spacing, touch } from '@/ui';

/** Choose which Progress sections are shown, and in which order. */
export function CustomizeProgressSheet({
  visible,
  layout,
  onChange,
  onClose,
}: {
  visible: boolean;
  layout: ProgressLayout;
  onChange: (layout: ProgressLayout) => void;
  onClose: () => void;
}) {
  const shown = layout.filter((i) => i.visible).length;
  return (
    <Sheet
      visible={visible}
      onClose={onClose}
      title="Customize Progress"
      testID="customize-progress"
    >
      <Text variant="bodySmall" tone="secondary">
        Choose what you want to see. Use the arrows to change the order.
      </Text>
      <ScrollView style={styles.list}>
        {layout.map((item, index) => {
          const info = PROGRESS_SECTION_INFO[item.id];
          return (
            <View key={item.id} style={styles.row} testID={`customize-row-${item.id}`}>
              <Switch
                value={item.visible}
                onValueChange={() => onChange(toggleSection(layout, item.id))}
                aria-label={`Show ${info.title}`}
                testID={`customize-toggle-${item.id}`}
                trackColor={{ false: colors.border, true: colors.accent }}
                thumbColor={colors.text}
                ios_backgroundColor={colors.border}
              />
              <View style={styles.texts}>
                <Text tone={item.visible ? 'primary' : 'tertiary'}>{info.title}</Text>
                <Text variant="caption" tone="tertiary" numberOfLines={1}>
                  {info.description}
                </Text>
              </View>
              <IconButton
                icon="chevron-up"
                size={18}
                accessibilityLabel={`Move ${info.title} up`}
                disabled={index === 0}
                onPress={() => onChange(moveSection(layout, item.id, -1))}
                testID={`customize-up-${item.id}`}
              />
              <IconButton
                icon="chevron-down"
                size={18}
                accessibilityLabel={`Move ${info.title} down`}
                disabled={index === layout.length - 1}
                onPress={() => onChange(moveSection(layout, item.id, 1))}
                testID={`customize-down-${item.id}`}
              />
            </View>
          );
        })}
      </ScrollView>
      <View style={styles.actions}>
        <Button
          label="Reset"
          variant="secondary"
          disabled={isDefaultLayout(layout)}
          onPress={() => onChange(DEFAULT_PROGRESS_LAYOUT.map((i) => ({ ...i })))}
          testID="customize-reset"
        />
        <View style={styles.flex}>
          <Button
            label={`Done · ${shown} shown`}
            onPress={onClose}
            fullWidth
            testID="customize-done"
          />
        </View>
      </View>
    </Sheet>
  );
}

const styles = StyleSheet.create({
  list: { flexGrow: 0 },
  row: {
    minHeight: touch.min + 8,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.sm,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  texts: { flex: 1, gap: 2, paddingLeft: spacing.xs },
  actions: { flexDirection: 'row', gap: spacing.md },
  flex: { flex: 1 },
});
