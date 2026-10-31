import { format } from 'date-fns';

import { greetingFor } from '@/lib/dates';
import { EmptyState, Screen } from '@/ui';

export default function HomeScreen() {
  const now = new Date();
  return (
    <Screen
      title={greetingFor(now.getHours())}
      subtitle={format(now, 'EEEE, d MMMM')}
      testID="home-screen"
    >
      <EmptyState
        icon="barbell-outline"
        title="No workouts yet"
        message="Workout logging, routines and the plate calculator arrive in Phase 3. Your weekly activity, records and recent sessions will appear here."
      />
    </Screen>
  );
}
