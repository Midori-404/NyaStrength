import { useQuery } from '@tanstack/react-query';

import { useRepositories } from '../RepositoryProvider';
import { queryKeys } from './keys';

export function useDatabaseInfo() {
  const repos = useRepositories();
  return useQuery({
    queryKey: queryKeys.databaseInfo,
    queryFn: () => repos.diagnostics.getDatabaseInfo(),
    meta: { tables: ['exercises', 'app_kv'] },
  });
}
