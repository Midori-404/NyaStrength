import { nextRoutine } from './nextRoutine';

describe('next routine', () => {
  it('is the one done longest ago, never-done first, in saved order on ties', () => {
    const r = (id: string, lastPerformedAt: number | null) => ({ id, lastPerformedAt });
    expect(nextRoutine([r('push', 30), r('pull', 50), r('legs', 10)])?.id).toBe('legs');
    expect(nextRoutine([r('push', 30), r('new', null), r('new2', null)])?.id).toBe('new');
    expect(nextRoutine([])).toBeNull();
  });
});
