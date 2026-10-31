import { useQuery } from '@tanstack/react-query';

import { useRepositories } from '../RepositoryProvider';

export function useReminders() {
  const repos = useRepositories();
  return useQuery({
    queryKey: ['reminders'],
    queryFn: () => repos.reminders.list(),
    meta: { tables: ['reminders', 'workout_templates'] },
  });
}
