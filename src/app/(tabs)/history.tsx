import { FlashList } from '@shopify/flash-list';
import { router } from 'expo-router';
import { useDeferredValue, useEffect, useMemo, useRef, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { useHistory } from '@/data/queries/history';
import { useProfile } from '@/data/queries/profile';
import { useExerciseChoice } from '@/features/exercises/choiceStore';
import { HistoryCalendar } from '@/features/history/HistoryCalendar';
import { HistoryRow } from '@/features/history/HistoryRow';
import { useRange } from '@/features/progress/useRange';
import { Chip, EmptyState, RangeFilter, Screen, SegmentedControl, TextField, spacing } from '@/ui';

export default function HistoryScreen() {
  const profile = useProfile();
  const unit = profile.data?.unitSystem ?? 'kg';
  const weekStartsOn = profile.data?.weekStartsOn ?? 1;
  const [mode, setMode] = useState<'list' | 'calendar'>('list');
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

  return (
    <Screen title="History" scroll={mode === 'calendar'} testID="history-screen">
      <SegmentedControl
        accessibilityLabel="History view"
        segments={[
          { value: 'list', label: 'List' },
          { value: 'calendar', label: 'Calendar' },
        ]}
        value={mode}
        onChange={setMode}
        testID="history-mode"
      />
      {mode === 'calendar' ? (
        <HistoryCalendar unit={unit} weekStartsOn={weekStartsOn} />
      ) : (
        <View style={styles.listRoot}>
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
            <RangeFilter value={rangeValue} onChange={setRangeValue} weekStartsOn={weekStartsOn} />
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
              {exercise ? <Chip label="Clear" onPress={() => setExercise(null)} /> : null}
            </ScrollView>
          </View>
          <View style={styles.list}>
            <FlashList
              data={items}
              keyExtractor={(i) => i.id}
              renderItem={({ item }) => <HistoryRow item={item} unit={unit} />}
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

const styles = StyleSheet.create({
  listRoot: { flex: 1, marginHorizontal: -spacing.lg },
  filters: { paddingHorizontal: spacing.lg, gap: spacing.sm, paddingBottom: spacing.sm },
  chips: { gap: spacing.sm },
  list: { flex: 1, minHeight: 200 },
});
