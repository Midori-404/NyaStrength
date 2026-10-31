import { useMutation, useQuery } from '@tanstack/react-query';

import type { ExerciseInput } from '@/core/domain/exercise';
import { useRepositories } from '../RepositoryProvider';
import type { ExerciseFilter } from '../repositories/exerciseRepository';
import { queryKeys } from './keys';

const EXERCISE_TABLES = ['exercises', 'exercise_favorites'] as const;

export function useExerciseList(filter: ExerciseFilter) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.exercises(filter),
    queryFn: () => repos.exercises.list(filter),
    meta: { tables: EXERCISE_TABLES },
    placeholderData: (previous) => previous, // keep the list visible while typing
  });
}

export function useExercise(id: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.exercise(id ?? ''),
    queryFn: () => repos.exercises.get(id!),
    enabled: Boolean(id),
    meta: { tables: EXERCISE_TABLES },
  });
}

export function useExerciseHistory(id: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.exerciseHistory(id ?? ''),
    queryFn: () => repos.exercises.history(id!),
    enabled: Boolean(id),
    meta: { tables: ['workout_sessions', 'workout_session_exercises', 'workout_sets'] },
  });
}

export function useExerciseMutations() {
  const repos = useRepositories();
  return {
    create: useMutation({ mutationFn: (input: ExerciseInput) => repos.exercises.create(input) }),
    update: useMutation({
      mutationFn: ({ id, input }: { id: string; input: ExerciseInput }) =>
        repos.exercises.update(id, input),
    }),
    remove: useMutation({ mutationFn: (id: string) => repos.exercises.remove(id) }),
    unarchive: useMutation({ mutationFn: (id: string) => repos.exercises.unarchive(id) }),
    setFavorite: useMutation({
      mutationFn: ({ id, favorite }: { id: string; favorite: boolean }) =>
        repos.exercises.setFavorite(id, favorite),
    }),
  };
}
