import { router } from 'expo-router';

import { useExerciseMutations } from '@/data/queries/exercises';
import { EMPTY_EXERCISE_FORM, ExerciseForm } from '@/features/exercises/ExerciseForm';
import { Screen, toast } from '@/ui';

export default function NewExerciseScreen() {
  const { create } = useExerciseMutations();
  return (
    <Screen title="New exercise" back testID="exercise-new">
      <ExerciseForm
        initial={EMPTY_EXERCISE_FORM}
        submitLabel="Create exercise"
        onSubmit={async (input) => {
          await create.mutateAsync(input);
          toast.show(`${input.name.trim()} created`, { tone: 'success' });
          router.back();
        }}
      />
    </Screen>
  );
}
