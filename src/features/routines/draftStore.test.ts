import { toTemplateDraft, useRoutineDraft } from './draftStore';

const pick = (id: string) => ({
  id,
  name: id.toUpperCase(),
  equipment: 'barbell' as const,
  loadType: 'weight_reps' as const,
});
const s = () => useRoutineDraft.getState();
const keys = () => s().draft!.exercises.map((e) => e.exerciseId);
const groups = () => s().draft!.exercises.map((e) => e.supersetGroupId);

describe('routine draft', () => {
  beforeEach(() => s().load(null, 'program-1'));

  it('starts empty and clean, then tracks changes', () => {
    expect(s().draft).toMatchObject({ name: '', programId: 'program-1', exercises: [] });
    expect(s().dirty).toBe(false);
    s().setFields({ name: 'Pull A' });
    expect(s().dirty).toBe(true);
  });

  it('adds exercises with default sets and rep targets', () => {
    s().addExercises([pick('a'), pick('b')], { repsMin: 6, repsMax: 10, sets: 4 });
    expect(keys()).toEqual(['a', 'b']);
    expect(s().draft!.exercises[0]!.sets).toHaveLength(4);
    expect(s().draft!.exercises[0]!.sets[0]).toMatchObject({
      targetRepsMin: 6,
      targetRepsMax: 10,
      setType: 'working',
    });
  });

  it('reorders and keeps supersets valid', () => {
    s().addExercises([pick('a'), pick('b'), pick('c')]);
    const [a, b] = s().draft!.exercises;
    s().linkWithNext(a!.key);
    expect(groups()[0]).not.toBeNull();
    expect(groups()[0]).toBe(groups()[1]);
    s().linkWithNext(b!.key); // extend to a tri-set
    expect(new Set(groups()).size).toBe(1);
    s().moveExercise(a!.key, 1);
    expect(keys()).toEqual(['b', 'a', 'c']);
    expect(new Set(groups()).size).toBe(1); // still contiguous
    s().unlink(s().draft!.exercises[1]!.key); // remove middle → splits into singles
    expect(groups()).toEqual([null, null, null]);
    s().removeExercise(s().draft!.exercises[0]!.key);
    expect(keys()).toEqual(['a', 'c']);
  });

  it('edits sets but never removes the last one', () => {
    s().addExercises([pick('a')], { repsMin: 8, repsMax: 12, sets: 1 });
    const ex = s().draft!.exercises[0]!;
    s().removeSet(ex.key, ex.sets[0]!.key);
    expect(s().draft!.exercises[0]!.sets).toHaveLength(1);
    s().updateSet(ex.key, ex.sets[0]!.key, { targetWeightKg: 100, setType: 'warmup' });
    s().addSet(ex.key);
    const sets = s().draft!.exercises[0]!.sets;
    expect(sets).toHaveLength(2);
    expect(sets[1]).toMatchObject({ targetWeightKg: 100, setType: 'working' });
    expect(sets[1]!.key).not.toBe(sets[0]!.key);
  });

  it('converts to repository input without UI keys', () => {
    s().setFields({ name: 'Legs' });
    s().addExercises([pick('a')]);
    s().updateExercise(s().draft!.exercises[0]!.key, { restSeconds: 180, instructions: 'Belt on' });
    const out = toTemplateDraft(s().draft!);
    expect(out).toMatchObject({
      name: 'Legs',
      programId: 'program-1',
      exercises: [{ exerciseId: 'a', restSeconds: 180, instructions: 'Belt on' }],
    });
    expect('key' in out.exercises[0]!.sets[0]!).toBe(false);
  });
});
