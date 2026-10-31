import Ionicons from '@expo/vector-icons/Ionicons';
import { format } from 'date-fns';
import { StyleSheet, View } from 'react-native';

import { NOTE_CATEGORY_LABELS } from '@/core/domain/workout';
import { formatDurationLong } from '@/core/session/session';
import { formatVolume, fromKg, toKg, type WeightUnit } from '@/core/units/units';
import type { SessionSummary } from '@/data/repositories/sessionRepository';
import { badgeInfo } from '@/features/records/badgeMeta';
import { RecordRow } from '@/features/records/RecordRow';
import { formatDuration, formatSetLine, SET_TYPE_LABELS } from '@/features/workout/format';
import {
  Button,
  Card,
  IconButton,
  NumberInput,
  SectionHeader,
  StatTile,
  Tag,
  Text,
  colors,
  spacing,
} from '@/ui';

export type WorkoutEditHandlers = {
  updateSet: (setId: string, patch: Record<string, number | null>) => void;
  deleteSet: (setId: string) => void;
  addSet: (sessionExerciseId: string) => void;
  deleteExercise: (sessionExerciseId: string, name: string) => void;
  addExercises: () => void;
};

/** Read view of a finished workout, with an optional inline editing mode (History). */
export function WorkoutView({
  summary: s,
  unit,
  editing = false,
  edit,
}: {
  summary: SessionSummary;
  unit: WeightUnit;
  editing?: boolean;
  edit?: WorkoutEditHandlers;
}) {
  return (
    <>
      <Text variant="bodySmall" tone="secondary">
        {format(s.startedAt, 'EEEE d MMMM yyyy, HH:mm')}
        {s.endedAt ? `–${format(s.endedAt, 'HH:mm')}` : ''}
      </Text>

      <View style={styles.tiles}>
        <StatTile label="Duration" value={formatDurationLong(s.durationMs)} />
        <StatTile label="Volume" value={formatVolume(s.totals.volumeKg, unit)} unit={unit} />
      </View>
      <View style={styles.tiles}>
        <StatTile label="Sets" value={String(s.totals.sets)} />
        <StatTile label="Reps" value={String(s.totals.reps)} />
      </View>

      {s.records.length > 0 ? (
        <>
          <SectionHeader title={`Personal records (${s.records.length})`} />
          <Card>
            {s.records.map((r, i) => (
              <RecordRow
                key={r.id}
                record={r}
                unit={unit}
                showDate={false}
                divider={i < s.records.length - 1}
              />
            ))}
          </Card>
        </>
      ) : null}

      {s.badges.length > 0 ? (
        <View style={styles.badges}>
          {s.badges.map((b) => {
            const info = badgeInfo(b.key);
            return info ? (
              <View key={b.key} style={styles.badge}>
                <Ionicons name={info.iconName} size={18} color={colors.prGold} />
                <Text variant="label">Badge earned: {info.title}</Text>
              </View>
            ) : null;
          })}
        </View>
      ) : null}

      <SectionHeader title="Exercises" />
      {s.exercises.map((e) => {
        const t = s.exerciseTotals[e.id];
        const duration = e.startedAt && e.completedAt ? e.completedAt - e.startedAt : null;
        const hasLoad = e.loadType !== 'duration' && e.loadType !== 'bodyweight_reps';
        return (
          <Card key={e.id} testID={`workout-exercise-${e.name}`}>
            <View style={styles.exercise}>
              <View style={styles.row}>
                <Text variant="title" style={styles.flex}>
                  {e.name}
                </Text>
                {e.skipped && e.sets.length === 0 ? <Tag label="Skipped" /> : null}
                {editing && edit ? (
                  <IconButton
                    icon="trash-outline"
                    tone="danger"
                    accessibilityLabel={`Remove ${e.name} from this workout`}
                    onPress={() => edit.deleteExercise(e.id, e.name)}
                  />
                ) : null}
              </View>
              {e.sets.map((set, i) =>
                editing && edit ? (
                  <View key={set.id} style={styles.editRow}>
                    <Text
                      variant="label"
                      tone={set.setType === 'working' ? 'primary' : 'accent'}
                      style={styles.setNo}
                    >
                      {set.setType === 'warmup' ? 'W' : i + 1}
                    </Text>
                    {e.loadType === 'duration' ? (
                      <NumberInput
                        label={`Set ${i + 1} seconds`}
                        value={set.durationSeconds}
                        onChange={(v) => edit.updateSet(set.id, { durationSeconds: v })}
                        max={86400}
                        width={72}
                      />
                    ) : (
                      <>
                        {hasLoad || e.loadType === 'bodyweight_reps' ? (
                          <NumberInput
                            label={`Set ${i + 1} weight in ${unit}`}
                            value={set.weightKg === null ? null : fromKg(set.weightKg, unit)}
                            onChange={(v) =>
                              edit.updateSet(set.id, {
                                weightKg: v === null ? null : toKg(v, unit),
                              })
                            }
                            decimals={2}
                            max={unit === 'kg' ? 2000 : 4409}
                            width={72}
                            placeholder={e.loadType === 'bodyweight_reps' ? '+0' : '–'}
                          />
                        ) : null}
                        <Text tone="tertiary">×</Text>
                        <NumberInput
                          label={`Set ${i + 1} reps`}
                          value={set.reps}
                          onChange={(v) => edit.updateSet(set.id, { reps: v })}
                          max={1000}
                          width={52}
                        />
                        <NumberInput
                          label={`Set ${i + 1} reps in reserve`}
                          value={set.rir}
                          onChange={(v) => edit.updateSet(set.id, { rir: v })}
                          max={10}
                          width={48}
                          placeholder="RIR"
                        />
                      </>
                    )}
                    <View style={styles.flex} />
                    <IconButton
                      icon="close"
                      size={18}
                      accessibilityLabel={`Delete set ${i + 1} (${SET_TYPE_LABELS[set.setType]})`}
                      onPress={() => edit.deleteSet(set.id)}
                    />
                  </View>
                ) : (
                  <Text
                    key={set.id}
                    variant="bodySmall"
                    numeric
                    tone={set.setType === 'warmup' ? 'tertiary' : 'primary'}
                  >
                    {set.setType === 'warmup' ? 'W' : i + 1}. {formatSetLine(set, e.loadType, unit)}
                    {set.rir !== null ? `  · RIR ${set.rir}` : ''}
                    {set.rpe !== null ? `  · RPE ${set.rpe}` : ''}
                    {set.setType === 'dropset'
                      ? '  · drop set'
                      : set.setType === 'failure'
                        ? '  · to failure'
                        : ''}
                  </Text>
                ),
              )}
              {editing && edit ? (
                <Button label="Add set" variant="ghost" onPress={() => edit.addSet(e.id)} />
              ) : null}
              {!editing && t && t.volumeKg > 0 ? (
                <Text variant="caption" tone="tertiary" numeric>
                  Volume {formatVolume(t.volumeKg, unit)} {unit}
                  {duration ? ` · ${formatDuration(Math.round(duration / 1000))}` : ''}
                </Text>
              ) : null}
              {e.notes.map((n) => (
                <Text
                  key={n.id}
                  variant="caption"
                  tone={n.category === 'injury' ? 'danger' : 'secondary'}
                >
                  {NOTE_CATEGORY_LABELS[n.category]}: {n.body}
                </Text>
              ))}
            </View>
          </Card>
        );
      })}
      {editing && edit ? (
        <Button label="Add exercises" variant="secondary" onPress={edit.addExercises} />
      ) : null}

      {s.notes.length ? (
        <>
          <SectionHeader title="Notes" />
          {s.notes.map((n) => (
            <Card key={n.id}>
              <Text variant="caption" tone="secondary">
                {NOTE_CATEGORY_LABELS[n.category].toUpperCase()}
              </Text>
              <Text variant="bodySmall">{n.body}</Text>
            </Card>
          ))}
        </>
      ) : null}
    </>
  );
}

const styles = StyleSheet.create({
  tiles: { flexDirection: 'row', gap: spacing.md },
  exercise: { gap: spacing.xs },
  row: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
  flex: { flex: 1 },
  editRow: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm, minHeight: 48 },
  setNo: { width: 20, textAlign: 'center' },
  badges: { gap: spacing.sm },
  badge: { flexDirection: 'row', alignItems: 'center', gap: spacing.sm },
});
