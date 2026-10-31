import { EmptyState, Screen } from '@/ui';

export default function WorkoutScreen() {
  return (
    <Screen title="Workout" testID="workout-screen">
      <EmptyState
        icon="barbell-outline"
        title="Workout tracking is in development"
        message="Phase 3 adds starting workouts, routines, the exercise library, the rest timer and the plate calculator."
      />
    </Screen>
  );
}
