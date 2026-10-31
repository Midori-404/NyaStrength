import { useQuery, useQueryClient, type QueryClient } from '@tanstack/react-query';
import { useMemo } from 'react';

import type { SetPatch } from '@/core/domain/workout';
import { useRepositories } from '../RepositoryProvider';
import type { Repositories } from '../repositories';
import type { SessionView } from '../repositories/sessionRepository';
import { queryKeys } from './keys';

export const SESSION_TABLES = [
  'workout_sessions',
  'workout_session_exercises',
  'workout_sets',
  'workout_notes',
  'exercises',
  'personal_records',
  'user_achievements',
  'profile',
] as const;

export function useActiveSession() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.activeSession,
    queryFn: () => repos.sessions.getActive(),
    meta: { tables: SESSION_TABLES },
  });
}

export function useSession(id: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.session(id ?? ''),
    queryFn: () => repos.sessions.get(id!),
    enabled: Boolean(id),
    meta: { tables: SESSION_TABLES },
  });
}

export function useSessionSummary(id: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.sessionSummary(id ?? ''),
    queryFn: () => repos.sessions.summary(id!),
    enabled: Boolean(id),
    meta: { tables: SESSION_TABLES },
  });
}

export function useRecentSessions(limit = 5) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.recentSessions(limit),
    queryFn: () => repos.sessions.recent(limit),
    meta: { tables: SESSION_TABLES },
  });
}

type SetUpdater = (set: SessionView['exercises'][number]['sets'][number]) => typeof set;

/**
 * Optimistically patches one set in the cached active session so the UI responds instantly.
 * The database write follows; its change event then refetches the authoritative state.
 */
async function patchCachedSet(client: QueryClient, setId: string, update: SetUpdater) {
  // Cancel in-flight refetches first: an older fetch landing after this optimistic patch would
  // briefly revert it (e.g. a completed set flickering back to "not done").
  await client.cancelQueries({ queryKey: queryKeys.activeSession });
  client.setQueryData<SessionView | null>(queryKeys.activeSession, (session) => {
    if (!session) return session;
    return {
      ...session,
      exercises: session.exercises.map((e) =>
        e.sets.some((s) => s.id === setId)
          ? { ...e, sets: e.sets.map((s) => (s.id === setId ? update(s) : s)) }
          : e,
      ),
    };
  });
}

/** Workout actions with optimistic updates for the hot path (editing and completing sets). */
export function createSessionActions(repos: Repositories, client: QueryClient) {
  const rollback = () => client.invalidateQueries({ queryKey: queryKeys.activeSession });
  return {
    async updateSet(setId: string, patch: SetPatch) {
      await patchCachedSet(client, setId, (s) => ({ ...s, ...patch }));
      try {
        await repos.sessions.updateSet(setId, patch);
      } catch (error) {
        await rollback();
        throw error;
      }
    },
    async completeSet(
      setId: string,
      fill: { weightKg?: number | null; reps?: number | null; durationSeconds?: number | null },
    ) {
      const now = Date.now();
      await patchCachedSet(client, setId, (s) => ({
        ...s,
        weightKg: s.weightKg ?? fill.weightKg ?? null,
        reps: s.reps ?? fill.reps ?? null,
        durationSeconds: s.durationSeconds ?? fill.durationSeconds ?? null,
        isCompleted: true,
        completedAt: s.completedAt ?? now,
      }));
      try {
        return await repos.sessions.completeSet(setId, fill);
      } catch (error) {
        await rollback();
        throw error;
      }
    },
    async uncompleteSet(setId: string) {
      await patchCachedSet(client, setId, (s) => ({ ...s, isCompleted: false, completedAt: null }));
      try {
        await repos.sessions.uncompleteSet(setId);
      } catch (error) {
        await rollback();
        throw error;
      }
    },
  };
}

export function useSessionActions() {
  const repos = useRepositories();
  const client = useQueryClient();
  return useMemo(() => createSessionActions(repos, client), [repos, client]);
}
