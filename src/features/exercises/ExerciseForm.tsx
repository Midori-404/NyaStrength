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
  SectionHeader,
  SegmentedControl,
  SwitchRow,
  Text,
  TextField,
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

      <SectionHeader title="Primary muscle" />
      <View style={styles.wrap}>
        {MUSCLE_GROUPS.map((m) => (
          <Chip
            key={m}
            label={MUSCLE_GROUP_LABELS[m]}
            selected={values.primaryMuscle === m}
            onPress={() => set('primaryMuscle', m)}
          />
        ))}
      </View>
      {errors.primaryMuscle ? (
        <Text variant="caption" tone="danger">
          {errors.primaryMuscle}
        </Text>
      ) : null}

      <SectionHeader title="Secondary muscles" />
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

      <SectionHeader title="Equipment" />
      <View style={styles.wrap}>
        {EQUIPMENT.map((e) => (
          <Chip
            key={e}
            label={EQUIPMENT_LABELS[e]}
            selected={values.equipment === e}
            onPress={() => set('equipment', e)}
          />
        ))}
      </View>
      {errors.equipment ? (
        <Text variant="caption" tone="danger">
          {errors.equipment}
        </Text>
      ) : null}

      <SectionHeader title="How it is logged" />
      <View style={styles.wrap}>
        {LOAD_TYPES.map((l) => (
          <Chip
            key={l}
            label={LOAD_TYPE_LABELS[l].title}
            selected={values.loadType === l}
            onPress={() => set('loadType', l)}
          />
        ))}
      </View>
      <Text variant="caption" tone="tertiary">
        {LOAD_TYPE_LABELS[values.loadType].hint}
      </Text>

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
});
