import { WorkoutSettings } from '@/features/profile/TrainingSettings';
import { Screen } from '@/ui';

/** Profile → Workout. */
export default function WorkoutSettingsScreen() {
  return (
    <Screen title="Workout" back testID="settings-workout">
      <WorkoutSettings />
    </Screen>
  );
}
