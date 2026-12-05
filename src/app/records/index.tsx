import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { BADGES } from '@/core/records/badges';
import { displayWeight } from '@/core/units/units';
import { useBadges, useRecentRecords } from '@/data/queries/history';
import { useUnitSystem } from '@/data/queries/profile';
import { badgeInfo } from '@/features/records/badgeMeta';
import { bestPerExercise } from '@/features/records/best';
import { formatRecordValue } from '@/features/records/format';
import {
  Button,
  Card,
  EmptyState,
  ListRow,
  Screen,
  SectionHeader,
  ShowMoreButton,
  Text,
  colors,
  radius,
  spacing,
  useShowMore,
} from '@/ui';

/** One badge tile: gold when earned, a lock and the goal when not. */
function Badge({
  badgeKey,
  achievedAt,
  inStrip = false,
}: {
  badgeKey: string;
  achievedAt: number | null;
  /** In the horizontal strip: a fixed-width tile (in the grid: a third of the row). */
  inStrip?: boolean;
}) {
  const b = BADGES.find((x) => x.key === badgeKey)!;
  const info = badgeInfo(b.key)!;
  const got = achievedAt !== null;
  return (
    <View
      style={[
        styles.badge,
        inStrip ? styles.badgeInStrip : styles.badgeInGrid,
        got ? styles.badgeEarned : styles.badgeLocked,
      ]}
      accessible
      aria-label={`${b.title}: ${got ? `earned ${format(achievedAt, 'd MMMM yyyy')}` : `not yet earned. ${b.description}`}`}
      testID={`badge-${b.key}`}
    >
      <Ionicons
        name={got ? info.iconName : 'lock-closed-outline'}
        size={24}
        color={got ? colors.prGold : colors.textTertiary}
      />
      <Text variant="label" align="center" numberOfLines={2}>
        {b.title}
      </Text>
      <Text variant="caption" tone="tertiary" align="center" numberOfLines={3}>
        {got ? format(achievedAt, 'd MMM yyyy') : b.description}
      </Text>
    </View>
  );
}

export default function RecordsScreen() {
  const unit = useUnitSystem();
  const badges = useBadges();
  const records = useRecentRecords(1000);
  const [allBadges, setAllBadges] = useState(false);
  const earned = useMemo(() => new Map((badges.data ?? []).map((b) => [b.key, b])), [badges.data]);
  const bests = useMemo(() => bestPerExercise(records.data ?? []), [records.data]);
  const page = useShowMore(bests);
  const earnedList = BADGES.filter((b) => earned.has(b.key));

  return (
    <Screen title="Records & badges" back testID="records-screen">
      <SectionHeader
        title={`Badges · ${earned.size} of ${BADGES.length}`}
        right={
          <Button
            label={allBadges ? 'Show less' : 'See all'}
            variant="ghost"
            onPress={() => setAllBadges((v) => !v)}
            testID="badges-toggle"
          />
        }
      />
      {allBadges ? (
        <View style={styles.grid}>
          {BADGES.map((b) => (
            <Badge
              key={b.key}
              badgeKey={b.key}
              achievedAt={earned.get(b.key)?.achievedAt ?? null}
            />
          ))}
        </View>
      ) : earnedList.length ? (
        <ScrollView
          horizontal
          showsHorizontalScrollIndicator={false}
          contentContainerStyle={styles.strip}
          testID="badges-strip"
        >
          {earnedList.map((b) => (
            <Badge
              key={b.key}
              badgeKey={b.key}
              achievedAt={earned.get(b.key)!.achievedAt}
              inStrip
            />
          ))}
        </ScrollView>
      ) : (
        <Text variant="bodySmall" tone="tertiary">
          Your first workout earns your first badge.
        </Text>
      )}

      <SectionHeader title={`Best per exercise${bests.length ? ` · ${bests.length}` : ''}`} />
      {bests.length ? (
        <>
          <Card padded={false}>
            {page.visible.map((e, i) => (
              <ListRow
                key={e.exerciseId}
                title={e.exerciseName}
                subtitle={[
                  e.top ? formatRecordValue(e.top, unit) : null,
                  e.e1rm ? `e1RM ${displayWeight(e.e1rm.value, unit, 1)} ${unit}` : null,
                ]
                  .filter(Boolean)
                  .join(' · ')}
                value={format(e.lastAt, 'd MMM')}
                onPress={() => router.push(`/exercises/${e.exerciseId}`)}
                divider={i < page.visible.length - 1}
                testID={`best-${e.exerciseName}`}
              />
            ))}
          </Card>
          <ShowMoreButton {...page} onPress={page.showMore} />
          <Text variant="caption" tone="tertiary">
            Tap an exercise for its full record history.
          </Text>
        </>
      ) : (
        <EmptyState
          icon="trophy-outline"
          title="No records yet"
          message="Your first workout of an exercise sets the baseline. Beat it next time to set a record."
        />
      )}
    </Screen>
  );
}

const styles = StyleSheet.create({
  grid: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  badge: {
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeEarned: { backgroundColor: 'rgba(242, 193, 78, 0.08)', borderColor: colors.prGold },
  badgeLocked: { backgroundColor: colors.surface, borderColor: colors.border, opacity: 0.7 },
  strip: { gap: spacing.sm },
  badgeInGrid: { width: '31%', flexGrow: 1 },
  badgeInStrip: { width: 112 },
});
