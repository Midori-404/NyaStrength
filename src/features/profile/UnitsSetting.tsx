import { StyleSheet, View } from 'react-native';

import type { UnitSystem } from '@/core/domain/enums';
import { useProfile, useUpdateProfile } from '@/data/queries/profile';
import { errorMessage } from '@/lib/errors';
import { Card, SegmentedControl, Text, spacing } from '@/ui';

const SEGMENTS = [
  { value: 'kg', label: 'Kilograms (kg)' },
  { value: 'lb', label: 'Pounds (lb)' },
] as const;

/** Preferred weight unit. Persisted to the profile row (SQLite) and later synced. */
export function UnitsSetting() {
  const profile = useProfile();
  const update = useUpdateProfile();
  const value: UnitSystem = profile.data?.unitSystem ?? 'kg';

  return (
    <Card>
      <View style={styles.body}>
        <Text variant="label">Weight unit</Text>
        <SegmentedControl
          testID="units-control"
          accessibilityLabel="Weight unit"
          segments={SEGMENTS}
          value={value}
          disabled={!profile.data || update.isPending}
          onChange={(unitSystem) => update.mutate({ unitSystem })}
        />
        <Text variant="caption" tone="tertiary">
          All weights are stored precisely and shown in your chosen unit. Lengths follow the same
          system (cm or in).
        </Text>
        {update.error ? (
          <Text variant="caption" tone="danger" role="alert">
            {errorMessage(update.error)}
          </Text>
        ) : null}
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  body: { gap: spacing.md },
});
