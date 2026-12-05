import type { TrainingPreferences } from '@/core/domain/settings';
import { useMutation, useQuery } from '@tanstack/react-query';

import type { ProfileUpdate } from '@/core/domain/profile';
import { useRepositories } from '../RepositoryProvider';
import { queryKeys } from './keys';

export function useProfile() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.profile,
    queryFn: () => repos.profile.get(),
    meta: { tables: ['profile'] },
  });
}

/** The user's display unit, defaulting to kg while the profile loads. */
export function useUnitSystem() {
  return useProfile().data?.unitSystem ?? 'kg';
}

/** Changes some training preferences (merged with the stored ones; see the repository). */
export function useUpdateTrainingPrefs() {
  const repos = useRepositories();
  return useMutation({
    mutationFn: (patch: Partial<TrainingPreferences>) => repos.profile.updateTrainingPrefs(patch),
  });
}

export function useUpdateProfile() {
  const repos = useRepositories();
  // Invalidation happens through the change bus; no manual cache juggling needed.
  return useMutation({
    mutationFn: (patch: ProfileUpdate) => repos.profile.update(patch),
  });
}
