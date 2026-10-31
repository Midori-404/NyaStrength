import { useLocalSearchParams } from 'expo-router';
import { useMemo, useState } from 'react';
import { Pressable, StyleSheet, TextInput, View } from 'react-native';

import type { UnitSystem } from '@/core/domain/enums';
import type { PlateInventory } from '@/core/domain/settings';
import { BAR_PRESETS, COLLAR_PRESETS, calculatePlates, type Loading } from '@/core/plates/plates';
import { formatNumber, parseDecimalInput } from '@/core/units/units';
import { useProfile, useUpdateProfile } from '@/data/queries/profile';
import { BarbellView } from '@/features/plates/BarbellView';
import {
  Button,
  Card,
  Chip,
  IconButton,
  Screen,
  SectionHeader,
  SegmentedControl,
  Stepper,
  SwitchRow,
  Text,
  colors,
  dialogs,
  radius,
  spacing,
  toast,
  typography,
} from '@/ui';

function LoadingList({ loading, unit }: { loading: Loading; unit: UnitSystem }) {
  if (loading.perSide.length === 0) {
    return <Text tone="secondary">Empty bar — no plates needed.</Text>;
  }
  return (
    <View style={styles.list}>
      <Text variant="caption" tone="secondary">
        EACH SIDE
      </Text>
      {loading.grouped.map((g) => (
        <Text key={g.weight} variant="title" numeric>
          {g.count} × {formatNumber(g.weight)} {unit}
        </Text>
      ))}
    </View>
  );
}

export default function PlateCalculatorScreen() {
  const params = useLocalSearchParams<{ target?: string; unit?: UnitSystem }>();
  const profile = useProfile();
  const update = useUpdateProfile();
  const [unitOverride, setUnitOverride] = useState<UnitSystem | null>(params.unit ?? null);
  const unit: UnitSystem = unitOverride ?? profile.data?.unitSystem ?? 'kg';
  const [text, setText] = useState(params.target ?? '');
  const [showInventory, setShowInventory] = useState(false);

  const inventory: PlateInventory | null = profile.data
    ? profile.data.equipment.plates[unit]
    : null;

  const saveInventory = (next: PlateInventory) => {
    if (!profile.data) return;
    update.mutate(
      {
        equipment: {
          ...profile.data.equipment,
          plates: { ...profile.data.equipment.plates, [unit]: next },
        },
      },
      { onError: (e) => toast.error(e) },
    );
  };

  const parsed = parseDecimalInput(text);
  const target = parsed.ok ? parsed.value : null;
  const result = useMemo(
    () =>
      inventory && target !== null
        ? calculatePlates({
            target,
            barWeight: inventory.barWeight,
            collarWeight: inventory.collarWeight,
            plates: inventory.plates,
          })
        : null,
    [inventory, target],
  );

  if (!inventory)
    return (
      <Screen title="Plate calculator" back>
        {null}
      </Screen>
    );

  const nudge = (delta: number) => {
    const base = target ?? inventory.barWeight;
    setText(formatNumber(Math.max(0, base + delta)));
  };

  const addPlate = async () => {
    const value = await dialogs.prompt({
      title: `Add plate (${unit})`,
      placeholder: unit === 'kg' ? 'e.g. 0.25' : 'e.g. 0.5',
      keyboardType: 'decimal-pad',
      validate: (v) => {
        const p = parseDecimalInput(v);
        if (!p.ok || p.value <= 0 || p.value > 100) return 'Enter a weight between 0 and 100';
        if (inventory.plates.some((x) => x.weight === p.value))
          return 'That plate is already listed';
        return null;
      },
    });
    if (value === null) return;
    const p = parseDecimalInput(value);
    if (!p.ok) return;
    saveInventory({
      ...inventory,
      plates: [...inventory.plates, { weight: p.value, pairs: 2 }].sort(
        (a, b) => b.weight - a.weight,
      ),
    });
  };

  return (
    <Screen title="Plate calculator" back testID="plate-calculator">
      <SegmentedControl
        accessibilityLabel="Unit"
        segments={[
          { value: 'kg', label: 'kg' },
          { value: 'lb', label: 'lb' },
        ]}
        value={unit}
        onChange={(u) => {
          setUnitOverride(u);
          setText('');
        }}
        testID="plates-unit"
      />

      <Card>
        <Text variant="caption" tone="secondary">
          TARGET WEIGHT ({unit})
        </Text>
        <View style={styles.targetRow}>
          <IconButton
            icon="remove"
            filled
            accessibilityLabel="Decrease target"
            onPress={() => nudge(unit === 'kg' ? -2.5 : -5)}
          />
          <TextInput
            value={text}
            onChangeText={setText}
            keyboardType="decimal-pad"
            placeholder={formatNumber(inventory.barWeight)}
            placeholderTextColor={colors.textTertiary}
            selectionColor={colors.accent}
            aria-label={`Target weight in ${unit}`}
            style={styles.targetInput}
            testID="plates-target"
          />
          <IconButton
            icon="add"
            filled
            accessibilityLabel="Increase target"
            onPress={() => nudge(unit === 'kg' ? 2.5 : 5)}
          />
        </View>
        {text !== '' && !parsed.ok ? (
          <Text variant="caption" tone="danger">
            {parsed.error}
          </Text>
        ) : null}
      </Card>

      {result?.kind === 'exact' ? (
        <Card>
          <BarbellView perSide={result.loading.perSide} unit={unit} />
          <LoadingList loading={result.loading} unit={unit} />
        </Card>
      ) : result?.kind === 'inexact' ? (
        <Card>
          <View style={styles.list}>
            <Text tone="danger" testID="plates-inexact">
              {formatNumber(result.requested)} {unit} can&apos;t be loaded exactly with your plates.
            </Text>
            <Text variant="bodySmall" tone="secondary">
              Nearest loadable weights:
            </Text>
            <View style={styles.row}>
              {result.below ? (
                <Button
                  label={`${formatNumber(result.below.total)} ${unit}`}
                  variant="secondary"
                  onPress={() => setText(formatNumber(result.below!.total))}
                />
              ) : null}
              {result.above ? (
                <Button
                  label={`${formatNumber(result.above.total)} ${unit}`}
                  variant="secondary"
                  onPress={() => setText(formatNumber(result.above!.total))}
                />
              ) : null}
            </View>
            {!result.above ? (
              <Text variant="caption" tone="tertiary">
                Nothing heavier is possible with the plates you own.
              </Text>
            ) : null}
          </View>
        </Card>
      ) : result?.kind === 'invalid' ? (
        <Card>
          <Text tone="danger">
            {result.reason === 'below_bar'
              ? `The bar${inventory.collarWeight ? ' and collars' : ''} alone weigh ${formatNumber(result.minimum)} ${unit}.`
              : 'Enter a number.'}
          </Text>
        </Card>
      ) : null}

      <SectionHeader title="Bar" />
      <View style={styles.wrap}>
        {[...new Set([...BAR_PRESETS[unit], inventory.barWeight])]
          .sort((a, b) => b - a)
          .map((w) => (
            <Chip
              key={w}
              label={`${formatNumber(w)} ${unit}`}
              selected={inventory.barWeight === w}
              onPress={() => saveInventory({ ...inventory, barWeight: w })}
            />
          ))}
        <Chip
          label="Other…"
          onPress={async () => {
            const v = await dialogs.prompt({
              title: `Bar weight (${unit})`,
              keyboardType: 'decimal-pad',
              initialValue: formatNumber(inventory.barWeight),
              validate: (x) => {
                const p = parseDecimalInput(x);
                return p.ok && p.value <= 100 ? null : 'Enter a weight between 0 and 100';
              },
            });
            const p = v === null ? null : parseDecimalInput(v);
            if (p?.ok) saveInventory({ ...inventory, barWeight: p.value });
          }}
        />
      </View>
      <Card padded={false}>
        <SwitchRow
          title="Competition collars"
          subtitle={`${formatNumber(COLLAR_PRESETS[unit])} ${unit} each`}
          value={inventory.collarWeight > 0}
          onChange={(on) =>
            saveInventory({ ...inventory, collarWeight: on ? COLLAR_PRESETS[unit] : 0 })
          }
          divider={false}
        />
      </Card>

      <SectionHeader
        title="Plates you own (pairs)"
        right={
          <Button
            label={showInventory ? 'Hide' : 'Edit'}
            variant="ghost"
            onPress={() => setShowInventory((v) => !v)}
            testID="plates-edit"
          />
        }
      />
      {showInventory ? (
        <Card padded={false}>
          {inventory.plates.map((p, i) => (
            <View key={p.weight} style={[styles.plateRow, i > 0 && styles.divider]}>
              <Text variant="title" numeric style={styles.flex}>
                {formatNumber(p.weight)} {unit}
              </Text>
              <Stepper
                label={`${formatNumber(p.weight)} ${unit} pairs`}
                value={p.pairs}
                min={0}
                max={20}
                onChange={(pairs) =>
                  saveInventory({
                    ...inventory,
                    plates: inventory.plates.map((x) =>
                      x.weight === p.weight ? { ...x, pairs } : x,
                    ),
                  })
                }
              />
              <IconButton
                icon="trash-outline"
                accessibilityLabel={`Remove ${formatNumber(p.weight)} ${unit} plates`}
                onPress={() =>
                  saveInventory({
                    ...inventory,
                    plates: inventory.plates.filter((x) => x.weight !== p.weight),
                  })
                }
              />
            </View>
          ))}
          <Pressable
            role="button"
            onPress={addPlate}
            style={styles.addPlate}
            aria-label="Add plate size"
          >
            <Text tone="accent">+ Add plate size</Text>
          </Pressable>
        </Card>
      ) : (
        <Text variant="bodySmall" tone="secondary">
          {inventory.plates
            .filter((p) => p.pairs > 0)
            .map((p) => `${formatNumber(p.weight)}×${p.pairs}`)
            .join('  ·  ') || 'No plates'}
        </Text>
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  targetRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.md, marginTop: spacing.sm },
  targetInput: {
    ...typography.display,
    flex: 1,
    minWidth: 0, // web inputs have a large intrinsic width; let flex size it
    width: '100%',
    color: colors.text,
    textAlign: 'center',
    fontVariant: ['tabular-nums'],
    backgroundColor: colors.surface2,
    borderRadius: radius.md,
    paddingVertical: spacing.sm,
  },
  list: { gap: spacing.sm },
  row: { flexDirection: 'row', gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  plateRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, padding: spacing.md },
  divider: { borderTopWidth: StyleSheet.hairlineWidth, borderTopColor: colors.border },
  flex: { flex: 1 },
  addPlate: {
    padding: spacing.lg,
    borderTopWidth: StyleSheet.hairlineWidth,
    borderTopColor: colors.border,
  },
});
