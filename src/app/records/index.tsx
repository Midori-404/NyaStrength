import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { router } from 'expo-router';
import { useMemo, useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import { RECORD_TYPES, type RecordType } from '@/core/domain/enums';
import { BADGES } from '@/core/records/badges';
import { RECORD_TYPE_LABELS } from '@/core/records/records';
import { useBadges, useRecentRecords } from '@/data/queries/history';
import { useUnitSystem } from '@/data/queries/profile';
import { badgeInfo } from '@/features/records/badgeMeta';
import { RecordRow } from '@/features/records/RecordRow';
import {
  Card,
  Chip,
  EmptyState,
  Screen,
  SectionHeader,
  ShowMoreButton,
  Text,
  colors,
  radius,
  spacing,
  useShowMore,
} from '@/ui';

export default function RecordsScreen() {
  const unit = useUnitSystem();
  const badges = useBadges();
  const records = useRecentRecords(500);
  const [type, setType] = useState<RecordType | null>(null);
  const earned = useMemo(() => new Map((badges.data ?? []).map((b) => [b.key, b])), [badges.data]);
  const list = (records.data ?? []).filter((r) => !type || r.recordType === type);
  const page = useShowMore(list);

  return (
    <Screen title="Records & badges" back testID="records-screen">
      <SectionHeader title={`Badges (${earned.size}/${BADGES.length})`} />
      <View style={styles.grid}>
        {BADGES.map((b) => {
          const got = earned.get(b.key);
          const info = badgeInfo(b.key)!;
          return (
            <View
              key={b.key}
              style={[styles.badge, got ? styles.badgeEarned : styles.badgeLocked]}
              accessible
              aria-label={`${b.title}: ${got ? `earned ${format(got.achievedAt, 'd MMMM yyyy')}` : `not yet earned. ${b.description}`}`}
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
                {got ? format(got.achievedAt, 'd MMM yyyy') : b.description}
              </Text>
            </View>
          );
        })}
      </View>

      <SectionHeader title="Personal records" />
      <ScrollView
        horizontal
        showsHorizontalScrollIndicator={false}
        contentContainerStyle={styles.chips}
      >
        <Chip label="All" selected={type === null} onPress={() => setType(null)} />
        {RECORD_TYPES.map((t) => (
          <Chip
            key={t}
            label={RECORD_TYPE_LABELS[t]}
            selected={type === t}
            onPress={() => setType(t)}
          />
        ))}
      </ScrollView>
      {list.length ? (
        <>
          <Card>
            {page.visible.map((r, i) => (
              <RecordRow
                key={r.id}
                record={r}
                unit={unit}
                divider={i < page.visible.length - 1}
                onPress={() => router.push(`/exercises/${r.exerciseId}`)}
              />
            ))}
          </Card>
          <ShowMoreButton {...page} onPress={page.showMore} />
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
    width: '31%',
    flexGrow: 1,
    borderRadius: radius.md,
    padding: spacing.md,
    alignItems: 'center',
    gap: spacing.xs,
    borderWidth: StyleSheet.hairlineWidth,
  },
  badgeEarned: { backgroundColor: 'rgba(242, 193, 78, 0.08)', borderColor: colors.prGold },
  badgeLocked: { backgroundColor: colors.surface, borderColor: colors.border, opacity: 0.7 },
  chips: { gap: spacing.sm },
});
