import { router, useLocalSearchParams } from 'expo-router';

import { useExercise, useExerciseMutations } from '@/data/queries/exercises';
import { ExerciseForm } from '@/features/exercises/ExerciseForm';
import { EmptyState, Screen, toast } from '@/ui';

export default function EditExerciseScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const exercise = useExercise(id);
  const { update } = useExerciseMutations();
  const e = exercise.data;
  return (
    <Screen title="Edit exercise" back>
      {exercise.isLoading ? null : !e || e.isBuiltin ? (
        <EmptyState icon="alert-circle-outline" title="This exercise can't be edited" />
      ) : (
        <ExerciseForm
          initial={{
            name: e.name,
            primaryMuscle: e.primaryMuscle,
            secondaryMuscles: e.secondaryMuscles,
            equipment: e.equipment,
            category: e.category,
            movementPattern: e.movementPattern,
            loadType: e.loadType,
            instructionsText: e.instructions.join('\n'),
            isUnilateral: e.isUnilateral,
          }}
          submitLabel="Save changes"
          onSubmit={async (input) => {
            await update.mutateAsync({ id: e.id, input });
            toast.show('Exercise updated', { tone: 'success' });
            router.back();
          }}
        />
      )}
    </Screen>
  );
}
