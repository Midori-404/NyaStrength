import { router } from 'expo-router';

import type { Repositories } from '@/data/repositories';
import { ActiveSessionError } from '@/data/repositories/shared';
import { dialogs, toast } from '@/ui';

/**
 * Starts a workout and opens it. If one is already in progress, offers to resume it instead
 * (only one open workout is allowed).
 */
export async function startWorkout(
  repos: Repositories,
  options: { templateId?: string; name?: string } = {},
) {
  try {
    await repos.sessions.start(options);
    router.push('/session/active');
  } catch (error) {
    if (error instanceof ActiveSessionError) {
      const resume = await dialogs.confirm({
        title: 'Workout in progress',
        message: 'Finish or cancel the current workout before starting another one.',
        confirmLabel: 'Resume current workout',
      });
      if (resume) router.push('/session/active');
      return;
    }
    toast.error(error);
  }
}
