/** Central query-key factory. Keys are arrays so related queries can be invalidated by prefix. */
export const queryKeys = {
  profile: ['profile'] as const,
  databaseInfo: ['diagnostics', 'database'] as const,
};
