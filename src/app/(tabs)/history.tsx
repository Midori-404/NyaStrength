import { FlashList } from '@shopify/flash-list';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useHistory } from '@/data/queries/history';
import { useProfile } from '@/data/queries/profile';
import type { HistoryItem } from '@/data/repositories/historyRepository';
import { useExerciseChoice } from '@/features/exercises/choiceStore';
import { HistoryCalendar } from '@/features/history/HistoryCalendar';
import { HistoryRow } from '@/features/history/HistoryRow';
import { useRange } from '@/features/progress/useRange';
import { Chip, EmptyState, IconButton, RangeFilter, Screen, Text, TextField, spacing } from '@/ui';

export default function HistoryScreen() {
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const weekStartsOn = profile.data?.weekStartsOn ?? 1;
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
  const [showFilters, setShowFilters] = useState(false);
  const [search, setSearch] = useState('');
  const deferred = useDeferredValue(search);
  const { value: rangeValue, setValue: setRangeValue, range } = useRange('all');
  const [exercise, setExercise] = useState<{ id: string; name: string } | null>(null);

  // Apply an exercise chosen in the picker (only when this screen asked for it).
  const awaitingChoice = useRef(false);
  const choiceSeq = useExerciseChoice((s) => s.seq);
  useEffect(() => {
    if (!awaitingChoice.current) return;
    awaitingChoice.current = false;
    const choice = useExerciseChoice.getState().choice;
    if (choice) setExercise(choice); // eslint-disable-line react-hooks/set-state-in-effect -- reacting to an external store event
  }, [choiceSeq]);

  const filter = useMemo(
    () => ({
      search: deferred.trim() || undefined,
      exerciseId: exercise?.id,
      from: rangeValue.key === 'all' ? undefined : range.from,
      to: rangeValue.key === 'all' ? undefined : range.to,
    }),
    [deferred, exercise, rangeValue.key, range],
  );
  const history = useHistory(filter);
  const items = useMemo(() => history.data?.pages.flat() ?? [], [history.data]);
  const filtered = Boolean(filter.search || filter.exerciseId || filter.from);

  // Month headings between the rows. A month whose workouts are not all loaded yet (more
  // pages to come) shows no count rather than a wrong one.
  const rows = useMemo(() => {
    const out: Row[] = [];
    let current = null as MonthRow | null;
    for (const item of items) {
      const key = format(item.startedAt, 'yyyy-MM');
      if (current?.key !== key) {
        current = { kind: 'month', key, label: format(item.startedAt, 'MMMM yyyy'), count: 0 };
        out.push(current);
      }
      current.count += 1;
      out.push({ kind: 'workout', item });
    }
    if (history.hasNextPage && current) current.count = -1;
    return out;
  }, [items, history.hasNextPage]);
  const searching = showFilters || filtered;

  return (
    <Screen
      title="History"
      scroll={mode === 'calendar'}
      testID="history-screen"
      headerRight={
        <View style={styles.headerActions}>
          {mode === 'list' ? (
            <IconButton
              icon={searching ? 'search' : 'search-outline'}
              accessibilityLabel={showFilters ? 'Hide search and filters' : 'Search and filters'}
              onPress={() => setShowFilters((v) => !v)}
              testID="history-search-toggle"
            />
          ) : null}
          <IconButton
            icon={mode === 'list' ? 'calendar-outline' : 'list-outline'}
            accessibilityLabel={mode === 'list' ? 'Show calendar' : 'Show list'}
            onPress={() => setMode(mode === 'list' ? 'calendar' : 'list')}
            testID={mode === 'list' ? 'history-mode-calendar' : 'history-mode-list'}
          />
        </View>
      }
    >
      {mode === 'calendar' ? (
        <HistoryCalendar unit={unit} weekStartsOn={weekStartsOn} />
      ) : (
        <View style={styles.listRoot}>
          {searching ? (
            <View style={styles.filters}>
              <TextField
                value={search}
                onChangeText={setSearch}
                placeholder="Search workouts or exercises"
                aria-label="Search workouts or exercises"
                autoCorrect={false}
                returnKeyType="search"
                testID="history-search"
              />
              <RangeFilter
                value={rangeValue}
                onChange={setRangeValue}
                weekStartsOn={weekStartsOn}
              />
              <ScrollView
                horizontal
                showsHorizontalScrollIndicator={false}
                contentContainerStyle={styles.chips}
              >
                <Chip
                  label={exercise ? `Exercise: ${exercise.name}` : 'Filter by exercise'}
                  selected={Boolean(exercise)}
                  onPress={() => {
                    awaitingChoice.current = true;
                    router.push({ pathname: '/exercises/pick', params: { target: 'filter' } });
                  }}
                  testID="history-exercise-filter"
                />
                {filtered ? (
                  <Chip
                    label="Clear all"
                    onPress={() => {
                      setExercise(null);
                      setSearch('');
                      setRangeValue({ key: 'all', custom: null });
                    }}
                    testID="history-clear"
                  />
                ) : null}
              </ScrollView>
            </View>
          ) : null}
          <View style={styles.list}>
            <FlashList
              data={rows}
              keyExtractor={(r) => (r.kind === 'month' ? `m-${r.key}` : r.item.id)}
              getItemType={(r) => r.kind}
              renderItem={({ item: r }) =>
                r.kind === 'month' ? (
                  <View style={styles.month} testID={`history-month-${r.key}`}>
                    <Text variant="caption" tone="tertiary" style={styles.monthLabel}>
                      {r.label.toUpperCase()}
                    </Text>
                    {r.count > 0 ? (
                      <Text variant="caption" tone="tertiary">
                        {r.count} workout{r.count === 1 ? '' : 's'}
                      </Text>
                    ) : null}
                  </View>
                ) : (
                  <HistoryRow item={r.item} unit={unit} showExercises={filtered} />
                )
              }
              onEndReached={() => {
                if (history.hasNextPage && !history.isFetchingNextPage)
                  void history.fetchNextPage();
              }}
              onEndReachedThreshold={0.5}
              ListEmptyComponent={
                history.isSuccess ? (
                  <EmptyState
                    icon={filtered ? 'search-outline' : 'calendar-outline'}
                    title={filtered ? 'No matching workouts' : 'No workouts yet'}
                    message={
                      filtered
                        ? 'Try another search or clear the filters.'
                        : 'Finished workouts appear here.'
                    }
                  />
                ) : null
              }
            />
          </View>
        </View>
      )}
    </Screen>
  );
}

type MonthRow = { kind: 'month'; key: string; label: string; count: number };
type Row = MonthRow | { kind: 'workout'; item: HistoryItem };

const styles = StyleSheet.create({
  headerActions: { flexDirection: 'row' },
  listRoot: { flex: 1, marginHorizontal: -spacing.lg },
  filters: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.sm },
  chips: { gap: spacing.sm },
  list: { flex: 1, minHeight: 200 },
  month: {
    flexDirection: 'row',
    justifyContent: 'space-between',
    paddingHorizontal: spacing.lg,
    paddingTop: spacing.lg,
    paddingBottom: spacing.xs,
  },
  monthLabel: { letterSpacing: 0.6 },
});
