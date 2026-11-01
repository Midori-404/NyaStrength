import { memo } from 'react';

import { elapsedMs, formatElapsed, type SessionClock } from '@/core/session/session';
import { useNow } from '@/lib/hooks/useNow';
import { Text } from '@/ui';

/**
 * The workout's elapsed time. Kept in its own component so the once-a-second tick re-renders
 * only this text, not the whole workout (cards, set rows).
 */
export const WorkoutClock = memo(function WorkoutClock({
  session,
  paused,
}: {
  session: SessionClock;
  paused: boolean;
}) {
  const now = useNow(1000, !paused);
  return (
    <Text variant="caption" tone={paused ? 'secondary' : 'accent'} numeric testID="elapsed">
      {paused ? 'Paused · ' : ''}
      {formatElapsed(elapsedMs(session, now))}
    </Text>
  );
});
