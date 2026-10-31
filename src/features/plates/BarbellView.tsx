import { StyleSheet, View } from 'react-native';

import type { UnitSystem } from '@/core/domain/enums';
import { formatNumber } from '@/core/units/units';
import { Text, colors, spacing } from '@/ui';

/**
 * Plate colours follow the international competition convention (red 25 kg / 55 lb,
 * blue 20 / 45, yellow 15 / 35, green 10 / 25, white 5 / 10), muted for the dark theme.
 * Small change plates are grey. Heights scale with weight.
 */
const KG_COLORS: Record<string, string> = {
  '25': '#C24545',
  '20': '#3C64C4',
  '15': '#C9A63A',
  '10': '#3E9558',
  '5': '#D9D9DE',
};
const LB_COLORS: Record<string, string> = {
  '55': '#C24545',
  '45': '#3C64C4',
  '35': '#C9A63A',
  '25': '#3E9558',
  '10': '#D9D9DE',
};

function plateColor(weight: number, unit: UnitSystem) {
  return (unit === 'kg' ? KG_COLORS : LB_COLORS)[String(weight)] ?? '#8A8A93';
}

function plateHeight(weight: number, unit: UnitSystem) {
  const max = unit === 'kg' ? 25 : 55;
  return Math.max(36, Math.min(140, 140 * Math.sqrt(weight / max)));
}

export function BarbellView({ perSide, unit }: { perSide: number[]; unit: UnitSystem }) {
  return (
    <View
      style={styles.root}
      accessible
      aria-label={
        perSide.length
          ? `Each side: ${perSide.map((p) => `${formatNumber(p)} ${unit}`).join(', ')}`
          : 'Empty bar'
      }
    >
      <View style={styles.sleeveEnd} />
      <View style={styles.collar} />
      <View style={styles.plates}>
        {perSide.map((w, i) => (
          <View
            key={i}
            style={[
              styles.plate,
              {
                height: plateHeight(w, unit),
                backgroundColor: plateColor(w, unit),
                width: w >= (unit === 'kg' ? 10 : 25) ? 22 : 14,
              },
            ]}
          >
            <Text variant="caption" style={styles.plateLabel} numberOfLines={1}>
              {formatNumber(w)}
            </Text>
          </View>
        ))}
      </View>
      <View style={styles.sleeve} />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { height: 160, flexDirection: 'row', alignItems: 'center', justifyContent: 'center' },
  sleeveEnd: { width: 60, height: 10, backgroundColor: colors.textTertiary, borderRadius: 2 },
  collar: { width: 10, height: 34, backgroundColor: colors.textSecondary, borderRadius: 2 },
  plates: { flexDirection: 'row', alignItems: 'center', gap: 2 },
  plate: { borderRadius: 4, alignItems: 'center', justifyContent: 'center' },
  plateLabel: {
    color: '#0B0B0D',
    fontSize: 10,
    transform: [{ rotate: '-90deg' }],
    width: 40,
    textAlign: 'center',
  },
  sleeve: {
    flex: 1,
    maxWidth: 80,
    height: 14,
    backgroundColor: colors.textTertiary,
    borderRadius: 2,
    marginLeft: spacing.xxs,
  },
});
