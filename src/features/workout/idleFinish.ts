import { isIdleTooLong } from '@/core/session/idle';
import type { Repositories } from '@/data/repositories';
import type { SessionSummary } from '@/data/repositories/sessionRepository';

export type IdleFinish = { summary: SessionSummary; idleMinutes: number };

/**
 * Finishes the open workout if it has been idle for longer than the user's setting. It ends
 * at its last activity, so its duration does not include the idle time. A workout with no
 * completed set is left open (there is nothing to save; it can be cancelled).
 */
export async function finishIfIdle(
  repos: Pick<Repositories, 'profile' | 'sessions'>,
  now: number,
): Promise<IdleFinish | null> {
  const minutes = (await repos.profile.get()).trainingPrefs.autoFinishIdleMinutes;
  if (minutes === null) return null;
  const session = await repos.sessions.getActive();
  if (!session || !isIdleTooLong(session, minutes, now)) return null;
  if (!session.exercises.some((e) => e.sets.some((s) => s.isCompleted))) return null;
  const summary = await repos.sessions.finish(session.id, { endedAt: session.lastActivityAt });
  return { summary, idleMinutes: minutes };
}
