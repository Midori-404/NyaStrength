import { router } from 'expo-router';
import { StyleSheet, View } from 'react-native';

import { elapsedMs, formatElapsed } from '@/core/session/session';
import type { SessionView } from '@/data/repositories/sessionRepository';
import { useNow } from '@/lib/hooks/useNow';
import { Button, Card, Text, colors, spacing } from '@/ui';

export function ActiveWorkoutCard({ session }: { session: SessionView }) {
  const now = useNow(1000);
  const done = session.exercises.reduce(
    (n, e) => n + e.sets.filter((s) => s.isCompleted).length,
    0,
  );
  return (
    <Card style={styles.card}>
      <View style={styles.body}>
        <Text variant="caption" tone="accent">
          {session.status === 'paused' ? 'WORKOUT PAUSED' : 'WORKOUT IN PROGRESS'}
        </Text>
        <Text variant="title">{session.name}</Text>
        <Text variant="bodySmall" tone="secondary" numeric>
          {formatElapsed(elapsedMs(session, now))} · {done} set{done === 1 ? '' : 's'} done
        </Text>
        <Button
          label="Resume workout"
          onPress={() => router.push('/session/active')}
          testID="resume-workout"
        />
      </View>
    </Card>
  );
}

const styles = StyleSheet.create({
  card: { borderColor: colors.accent },
  body: { gap: spacing.sm },
});
