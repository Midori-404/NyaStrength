import { ValidationError, errorMessage, fromZodIssues, rootCause } from './errors';

describe('error helpers', () => {
  it('unwraps nested causes (drizzle wraps SQLite errors)', () => {
    const sqlite = new Error('CHECK constraint failed: workout_sets_reps');
    const wrapped = new Error('Failed query: insert into ...', { cause: sqlite });
    expect(rootCause(wrapped)).toBe(sqlite);
    expect(errorMessage(wrapped)).toBe('CHECK constraint failed: workout_sets_reps');
  });

  it('keeps validation messages and handles non-errors', () => {
    expect(errorMessage(new ValidationError('Enter a value'))).toBe('Enter a value');
    expect(errorMessage('plain')).toBe('plain');
    expect(errorMessage(42)).toBe('Something went wrong');
  });

  it('maps zod issues to field errors (first message per field)', () => {
    const error = fromZodIssues([
      { path: ['reps'], message: 'Too big' },
      { path: ['reps'], message: 'Second' },
      { path: [], message: 'Root' },
    ]);
    expect(error.message).toBe('Too big');
    expect(error.fieldErrors).toEqual({ reps: 'Too big', _: 'Root' });
  });
});
