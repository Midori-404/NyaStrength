import Ionicons from '@expo/vector-icons/Ionicons';
import { FlashList } from '@shopify/flash-list';
import { memo, useCallback, useDeferredValue, useMemo, useState } from 'react';
import { Pressable, ScrollView, StyleSheet, View } from 'react-native';

import {
  EQUIPMENT,
  EQUIPMENT_LABELS,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_LABELS,
  type Equipment,
  type MuscleGroup,
} from '@/core/domain/enums';
import { useExerciseList, useExerciseMutations } from '@/data/queries/exercises';
import type { ExerciseListItem } from '@/data/repositories/exerciseRepository';
import { Chip, EmptyState, Text, TextField, colors, spacing, toast, touch } from '@/ui';

type Props = {
  mode: 'browse' | 'pick';
  selected?: readonly string[];
  onPress: (exercise: ExerciseListItem) => void;
};

const Row = memo(function Row({
  item,
  mode,
  selectedIndex,
  onPress,
  onToggleFavorite,
}: {
  item: ExerciseListItem;
  mode: Props['mode'];
  selectedIndex: number;
  onPress: (e: ExerciseListItem) => void;
  onToggleFavorite: (e: ExerciseListItem) => void;
}) {
  const selected = selectedIndex >= 0;
  return (
    <Pressable
      role="button"
      aria-label={`${item.name}${selected ? ', selected' : ''}`}
      aria-selected={selected}
      onPress={() => onPress(item)}
      style={({ pressed }) => [
        styles.row,
        selected && styles.rowSelected,
        pressed && styles.pressed,
      ]}
      testID={`exercise-row-${item.name}`}
    >
      {mode === 'pick' ? (
        <View style={[styles.check, selected && styles.checkOn]}>
          {selected ? (
            <Text variant="caption" tone="onAccent" numeric>
              {selectedIndex + 1}
            </Text>
          ) : null}
        </View>
      ) : null}
      <View style={styles.texts}>
        <Text numberOfLines={1}>{item.name}</Text>
        <Text variant="bodySmall" tone="secondary" numberOfLines={1}>
          {MUSCLE_GROUP_LABELS[item.primaryMuscle]} · {EQUIPMENT_LABELS[item.equipment]}
          {item.isBuiltin ? '' : ' · Custom'}
          {item.archived ? ' · Archived' : ''}
        </Text>
      </View>
      <Pressable
        role="button"
        aria-label={
          item.isFavorite ? `Remove ${item.name} from favourites` : `Add ${item.name} to favourites`
        }
        hitSlop={10}
        onPress={() => onToggleFavorite(item)}
        style={styles.star}
      >
        <Ionicons
          name={item.isFavorite ? 'star' : 'star-outline'}
          size={20}
          color={item.isFavorite ? colors.accent : colors.textTertiary}
        />
      </Pressable>
    </Pressable>
  );
});

export function ExerciseBrowser({ mode, selected = [], onPress }: Props) {
  const [search, setSearch] = useState('');
  const [muscle, setMuscle] = useState<MuscleGroup | null>(null);
  const [equipment, setEquipment] = useState<Equipment | null>(null);
  const [favoritesOnly, setFavoritesOnly] = useState(false);
  const [customOnly, setCustomOnly] = useState(false);
  const deferredSearch = useDeferredValue(search);

  const filter = useMemo(
    () => ({
      search: deferredSearch.trim() || undefined,
      muscles: muscle ? [muscle] : undefined,
      equipment: equipment ? [equipment] : undefined,
      favoritesOnly: favoritesOnly || undefined,
      customOnly: customOnly || undefined,
    }),
    [deferredSearch, muscle, equipment, favoritesOnly, customOnly],
  );
  const list = useExerciseList(filter);
  const { setFavorite } = useExerciseMutations();

  const toggleFavorite = useCallback(
    (e: ExerciseListItem) =>
      setFavorite.mutate(
        { id: e.id, favorite: !e.isFavorite },
        { onError: (error) => toast.error(error) },
      ),
    [setFavorite],
  );

  const renderItem = useCallback(
    ({ item }: { item: ExerciseListItem }) => (
      <Row
        item={item}
        mode={mode}
        selectedIndex={selected.indexOf(item.id)}
        onPress={onPress}
        onToggleFavorite={toggleFavorite}
      />
    ),
    [mode, selected, onPress, toggleFavorite],
  );

  return (
    <View style={styles.root}>
      <View style={styles.filters}>
        <TextField
          value={search}
          onChangeText={setSearch}
          placeholder="Search exercises"
          aria-label="Search exercises"
          autoCorrect={false}
          autoCapitalize="none"
          clearButtonMode="while-editing"
          returnKeyType="search"
          testID="exercise-search"
        />
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          <Chip
            label="★ Favourites"
            selected={favoritesOnly}
            onPress={() => setFavoritesOnly((v) => !v)}
            testID="filter-favourites"
          />
          <Chip
            label="Custom"
            selected={customOnly}
            onPress={() => setCustomOnly((v) => !v)}
            testID="filter-custom"
          />
          {MUSCLE_GROUPS.map((m) => (
            <Chip
              key={m}
              label={MUSCLE_GROUP_LABELS[m]}
              selected={muscle === m}
              onPress={() => setMuscle((cur) => (cur === m ? null : m))}
            />
          ))}
        </ScrollView>
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.chips}
        >
          {EQUIPMENT.map((e) => (
            <Chip
              key={e}
              label={EQUIPMENT_LABELS[e]}
              selected={equipment === e}
              onPress={() => setEquipment((cur) => (cur === e ? null : e))}
            />
          ))}
        </ScrollView>
        <Text variant="caption" tone="tertiary" aria-live="polite">
          {list.data
            ? `${list.data.length} exercise${list.data.length === 1 ? '' : 's'}`
            : 'Loading…'}
        </Text>
      </View>
      <FlashList
        data={list.data ?? []}
        keyExtractor={(item) => item.id}
        renderItem={renderItem}
        extraData={selected}
        keyboardShouldPersistTaps="handled"
        contentContainerStyle={styles.listContent}
        ListEmptyComponent={
          list.isSuccess ? (
            customOnly && !filter.search && !filter.muscles && !filter.equipment ? (
              <EmptyState
                icon="create-outline"
                title="No custom exercises yet"
                message="Exercises you create appear here. Use the + button to add one."
              />
            ) : (
              <EmptyState
                icon="search-outline"
                title="No exercises found"
                message="Try another search or clear the filters. You can also create a custom exercise."
              />
            )
          ) : null
        }
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { flex: 1 },
  filters: { paddingHorizontal: spacing.lg, paddingTop: spacing.sm, gap: spacing.sm },
  chips: { gap: spacing.sm, paddingRight: spacing.lg },
  listContent: { paddingBottom: 120 },
  row: {
    minHeight: touch.min + 12,
    paddingHorizontal: spacing.lg,
    paddingVertical: spacing.sm,
    flexDirection: 'row',
    alignItems: 'center',
    gap: spacing.md,
    borderBottomWidth: StyleSheet.hairlineWidth,
    borderBottomColor: colors.border,
  },
  rowSelected: { backgroundColor: colors.accentMuted },
  pressed: { backgroundColor: colors.surface2 },
  texts: { flex: 1, gap: 2 },
  star: { padding: spacing.xs },
  check: {
    width: 24,
    height: 24,
    borderRadius: 12,
    borderWidth: 2,
    borderColor: colors.border,
    alignItems: 'center',
    justifyContent: 'center',
  },
  checkOn: { backgroundColor: colors.accent, borderColor: colors.accent },
});
