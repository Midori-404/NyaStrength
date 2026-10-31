import { router } from 'expo-router';

import { ExerciseBrowser } from '@/features/exercises/ExerciseBrowser';
import { IconButton, Screen } from '@/ui';

/** Exercise library (browse mode). */
export default function ExerciseLibraryScreen() {
  return (
    <Screen
      title="Exercise library"
      back
      scroll={false}
      headerRight={
        <IconButton
          icon="add"
          accessibilityLabel="Create custom exercise"
          onPress={() => router.push('/exercises/new')}
        />
      }
      testID="exercise-library"
    >
      <ExerciseBrowser mode="browse" onPress={(e) => router.push(`/exercises/${e.id}`)} />
    </Screen>
  );
}
