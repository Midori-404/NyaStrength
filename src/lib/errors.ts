/** Thrown when user input fails validation. Carries per-field messages for forms. */
export class ValidationError extends Error {
  readonly fieldErrors: Record<string, string>;

  constructor(message: string, fieldErrors: Record<string, string> = {}) {
    super(message);
    this.name = 'ValidationError';
    this.fieldErrors = fieldErrors;
  }
}

/** Thrown when a referenced record does not exist (or is soft-deleted). */
export class NotFoundError extends Error {
  constructor(entity: string, id: string) {
    super(`${entity} ${id} not found`);
    this.name = 'NotFoundError';
  }
}

/**
 * Innermost cause of an error. Drizzle wraps driver failures in DrizzleQueryError
 * ("Failed query: <sql>") and keeps the SQLite error (e.g. CHECK / FOREIGN KEY) in `cause`.
 */
export function rootCause(error: unknown): unknown {
  let current = error;
  for (let depth = 0; depth < 10; depth++) {
    const cause = (current as { cause?: unknown } | null)?.cause;
    if (cause === undefined || cause === null || cause === current) break;
    current = cause;
  }
  return current;
}

/** Human-readable message for any thrown value (never the raw SQL of a failed query). */
export function errorMessage(error: unknown): string {
  if (error instanceof ValidationError) return error.message;
  const root = rootCause(error);
  if (root instanceof Error) return root.message;
  if (typeof root === 'string') return root;
  return 'Something went wrong';
}

/** Convert a zod error into a ValidationError with a field → message map. */
export function fromZodIssues(
  issues: readonly { path: readonly PropertyKey[]; message: string }[],
): ValidationError {
  const fieldErrors: Record<string, string> = {};
  for (const issue of issues) {
    const key = issue.path.map(String).join('.') || '_';
    fieldErrors[key] ??= issue.message;
  }
  const first = issues[0]?.message ?? 'Invalid input';
  return new ValidationError(first, fieldErrors);
}
