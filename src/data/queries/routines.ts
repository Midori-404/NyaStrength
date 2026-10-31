import { useQuery } from '@tanstack/react-query';

import { useRepositories } from '../RepositoryProvider';
import { queryKeys } from './keys';

const ROUTINE_TABLES = [
  'workout_programs',
  'workout_templates',
  'workout_template_exercises',
  'workout_template_sets',
  'exercises',
] as const;

export function usePrograms() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.programs,
    queryFn: () => repos.routines.listPrograms(),
    meta: { tables: ['workout_programs'] },
  });
}

export function useTemplates() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.templates,
    queryFn: () => repos.routines.listTemplates(),
    meta: { tables: [...ROUTINE_TABLES, 'workout_sessions'] },
  });
}

export function useTemplate(id: string | undefined) {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.template(id ?? ''),
    queryFn: () => repos.routines.getTemplate(id!),
    enabled: Boolean(id),
    meta: { tables: ROUTINE_TABLES },
  });
}
