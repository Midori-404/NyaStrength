import Ionicons from '@expo/vector-icons/Ionicons';
import { useState } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';

import {
  EQUIPMENT,
  EQUIPMENT_LABELS,
  LOAD_TYPES,
  MOVEMENT_PATTERNS,
  MOVEMENT_PATTERN_LABELS,
  MUSCLE_GROUPS,
  MUSCLE_GROUP_LABELS,
  type Equipment,
  type ExerciseCategory,
  type LoadType,
  type MovementPattern,
  type MuscleGroup,
} from '@/core/domain/enums';
import {
  exerciseInputSchema,
  instructionsFromText,
  type ExerciseInput,
} from '@/core/domain/exercise';
import { ValidationError, errorMessage, fromZodIssues } from '@/lib/errors';
import {
  Button,
  Card,
  Chip,
  ListRow,
  SectionHeader,
  SegmentedControl,
  SwitchRow,
  Text,
  TextField,
  colors,
  dialogs,
  spacing,
} from '@/ui';

export const LOAD_TYPE_LABELS: Record<LoadType, { title: string; hint: string }> = {
  weight_reps: { title: 'Weight × reps', hint: 'Barbell, dumbbell, machine, cable…' },
  bodyweight_reps: { title: 'Bodyweight reps', hint: 'Push-ups, sit-ups. Optional added weight.' },
  weighted_bodyweight: { title: 'Weighted bodyweight', hint: 'Log the added weight (belt, vest).' },
  assisted_bodyweight: {
    title: 'Assisted bodyweight',
    hint: 'Log the assistance (machine, band).',
  },
  duration: { title: 'Duration', hint: 'Holds and timed sets (plank).' },
};

export type ExerciseFormValues = {
  name: string;
  primaryMuscle: MuscleGroup | null;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment | null;
  category: ExerciseCategory;
  movementPattern: MovementPattern;
  loadType: LoadType;
  instructionsText: string;
  isUnilateral: boolean;
};

export const EMPTY_EXERCISE_FORM: ExerciseFormValues = {
  name: '',
  primaryMuscle: null,
  secondaryMuscles: [],
  equipment: null,
  category: 'compound',
  movementPattern: 'isolation',
  loadType: 'weight_reps',
  instructionsText: '',
  isUnilateral: false,
};

function toInput(v: ExerciseFormValues): ExerciseInput {
  return {
    name: v.name,
    primaryMuscle: v.primaryMuscle as MuscleGroup,
    secondaryMuscles: v.secondaryMuscles,
    equipment: v.equipment as Equipment,
    category: v.category,
    movementPattern: v.movementPattern,
    loadType: v.loadType,
    instructions: instructionsFromText(v.instructionsText),
    isUnilateral: v.isUnilateral,
  };
}

/** A required choice as one row: its value (or "Choose"), opening a list of options. */
function ChoiceRow<T extends string>(p: {
  title: string;
  value: string | null;
  error?: string;
  options: { value: T; label: string }[];
  onChoose: (value: T) => void;
  last?: boolean;
  testID: string;
}) {
  return (
    <>
      <ListRow
        title={p.title}
        value={p.value ?? 'Choose'}
        onPress={() =>
          dialogs.actions({
            title: p.title,
            actions: p.options.map((o) => ({ label: o.label, onPress: () => p.onChoose(o.value) })),
          })
        }
        divider={!p.last && !p.error}
        testID={p.testID}
      />
      {p.error ? (
        <Text variant="caption" tone="danger" style={styles.rowError}>
          {p.error}
        </Text>
      ) : null}
    </>
  );
}

export function ExerciseForm({
  initial,
  submitLabel,
  onSubmit,
}: {
  initial: ExerciseFormValues;
  submitLabel: string;
  onSubmit: (input: ExerciseInput) => Promise<void>;
}) {
  const [values, setValues] = useState(initial);
  // Optional details start open when editing an exercise that has some.
  const [more, setMore] = useState(
    initial.secondaryMuscles.length > 0 ||
      initial.instructionsText.trim() !== '' ||
      initial.isUnilateral,
  );
  const [errors, setErrors] = useState<Record<string, string>>({});
  const [saving, setSaving] = useState(false);
  const set = <K extends keyof ExerciseFormValues>(key: K, value: ExerciseFormValues[K]) => {
    setValues((v) => ({ ...v, [key]: value }));
    setErrors((e) => ({ ...e, [key]: '' }));
  };

  const submit = async () => {
    const input = toInput(values);
    const parsed = exerciseInputSchema.safeParse(input);
    if (!parsed.success) {
      setErrors(fromZodIssues(parsed.error.issues).fieldErrors);
      return;
    }
    setSaving(true);
    try {
      await onSubmit(input);
    } catch (error) {
      if (error instanceof ValidationError && Object.keys(error.fieldErrors).length) {
        setErrors(error.fieldErrors);
      } else {
        setErrors({ _: errorMessage(error) });
      }
      setSaving(false);
    }
  };

  return (
    <View style={styles.root}>
      <TextField
        label="Name"
        value={values.name}
        onChangeText={(v) => set('name', v)}
        placeholder="e.g. Landmine Press"
        error={errors.name}
        maxLength={100}
        testID="exercise-name"
      />

      <Card padded={false}>
        <ChoiceRow
          title="Primary muscle"
          value={values.primaryMuscle ? MUSCLE_GROUP_LABELS[values.primaryMuscle] : null}
          error={errors.primaryMuscle}
          options={MUSCLE_GROUPS.map((m) => ({ value: m, label: MUSCLE_GROUP_LABELS[m] }))}
          onChoose={(m) =>
            setValues((v) => ({
              ...v,
              primaryMuscle: m,
              secondaryMuscles: v.secondaryMuscles.filter((x) => x !== m),
            }))
          }
          testID="exercise-primary"
        />
        <ChoiceRow
          title="Equipment"
          value={values.equipment ? EQUIPMENT_LABELS[values.equipment] : null}
          error={errors.equipment}
          options={EQUIPMENT.map((e) => ({ value: e, label: EQUIPMENT_LABELS[e] }))}
          onChoose={(e) => set('equipment', e)}
          testID="exercise-equipment"
        />
        <ChoiceRow
          title="How it's logged"
          value={LOAD_TYPE_LABELS[values.loadType].title}
          options={LOAD_TYPES.map((l) => ({
            value: l,
            label: `${LOAD_TYPE_LABELS[l].title} (${LOAD_TYPE_LABELS[l].hint.replace(/\.$/, '')})`,
          }))}
          onChoose={(l) => set('loadType', l)}
          last
          testID="exercise-load-type"
        />
      </Card>

      <Button
        label={more ? 'Fewer details' : 'More details (optional)'}
        variant="ghost"
        icon={
          <Ionicons name={more ? 'chevron-up' : 'chevron-down'} size={16} color={colors.text} />
        }
        onPress={() => setMore((v) => !v)}
        testID="exercise-more"
      />
      {more ? (
        <>
          <SectionHeader title="Also works" />
          <View style={styles.wrap}>
            {MUSCLE_GROUPS.filter((m) => m !== values.primaryMuscle).map((m) => {
              const on = values.secondaryMuscles.includes(m);
              return (
                <Chip
                  key={m}
                  label={MUSCLE_GROUP_LABELS[m]}
                  selected={on}
                  onPress={() =>
                    set(
                      'secondaryMuscles',
                      on
                        ? values.secondaryMuscles.filter((x) => x !== m)
                        : [...values.secondaryMuscles, m],
                    )
                  }
                />
              );
            })}
          </View>

          <SectionHeader title="Category" />
          <SegmentedControl
            accessibilityLabel="Category"
            segments={[
              { value: 'compound', label: 'Compound' },
              { value: 'isolation', label: 'Isolation' },
            ]}
            value={values.category}
            onChange={(c) => set('category', c)}
          />

          <SectionHeader title="Movement pattern" />
          <ScrollView
            horizontal
            showsHorizontalScrollIndicator={false}
            contentContainerStyle={styles.row}
          >
            {MOVEMENT_PATTERNS.map((p) => (
              <Chip
                key={p}
                label={MOVEMENT_PATTERN_LABELS[p]}
                selected={values.movementPattern === p}
                onPress={() => set('movementPattern', p)}
              />
            ))}
          </ScrollView>

          <Card padded={false}>
            <SwitchRow
              title="One side at a time"
              subtitle="Single-arm or single-leg movement"
              value={values.isUnilateral}
              onChange={(v) => set('isUnilateral', v)}
              divider={false}
            />
          </Card>

          <TextField
            label="Instructions (one step per line)"
            value={values.instructionsText}
            onChangeText={(v) => set('instructionsText', v)}
            multiline
            placeholder={'Set up…\nBrace…\nPress…'}
            error={errors.instructions}
          />
        </>
      ) : null}

      {errors._ ? (
        <Text tone="danger" role="alert">
          {errors._}
        </Text>
      ) : null}
      <Button
        label={submitLabel}
        onPress={submit}
        loading={saving}
        size="lg"
        fullWidth
        testID="exercise-save"
      />
    </View>
  );
}

const styles = StyleSheet.create({
  root: { gap: spacing.md },
  wrap: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.sm },
  row: { gap: spacing.sm },
  rowError: { paddingHorizontal: spacing.lg, paddingBottom: spacing.sm },
});
