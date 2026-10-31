import { emptyTemplateSet, type TemplateDraft } from '@/core/domain/routine';
import { builtinIds } from '@/lib/deterministicIds';
import { NotFoundError, ValidationError } from '@/lib/errors';
import { createTestRepos } from '../helpers/testRepos';

const BENCH = builtinIds.exercise('barbell-bench-press');
const RAISE = builtinIds.exercise('dumbbell-lateral-raise');
const PUSHDOWN = builtinIds.exercise('triceps-pushdown');

const sets = (n: number, reps: [number, number] = [8, 12], weight: number | null = null) =>
  Array.from({ length: n }, () => ({
    ...emptyTemplateSet(),
    targetRepsMin: reps[0],
    targetRepsMax: reps[1],
    targetWeightKg: weight,
  }));

function pushDay(programId: string | null = null): TemplateDraft {
  return {
    name: 'Push A',
    programId,
    dayLabel: 'Day 1',
    notes: 'Heavy day',
    exercises: [
      {
        exerciseId: BENCH,
        supersetGroupId: null,
        restSeconds: 180,
        instructions: 'Pause first rep',
        sets: sets(3, [5, 8], 80),
      },
      {
        exerciseId: RAISE,
        supersetGroupId: 'ss',
        restSeconds: 60,
        instructions: null,
        sets: sets(3),
      },
      {
        exerciseId: PUSHDOWN,
        supersetGroupId: 'ss',
        restSeconds: 60,
        instructions: null,
        sets: sets(3),
      },
    ],
  };
}

describe('programs', () => {
  it('creates, renames and deletes programs; routines survive as ungrouped', async () => {
    const t = await createTestRepos();
    const p = await t.repos.routines.createProgram({ name: 'PPL', splitType: 'ppl' });
    const routine = await t.repos.routines.saveTemplate(pushDay(p));
    await t.repos.routines.updateProgram(p, { name: 'PPL 6-day', splitType: 'ppl' });
    expect((await t.repos.routines.listPrograms())[0]?.name).toBe('PPL 6-day');
    await t.repos.routines.deleteProgram(p);
    expect(await t.repos.routines.listPrograms()).toEqual([]);
    expect((await t.repos.routines.getTemplate(routine))?.programId).toBeNull();
    await expect(t.repos.routines.createProgram({ name: '', splitType: 'ppl' })).rejects.toThrow(
      ValidationError,
    );
  });
});

describe('routine builder', () => {
  it('saves a full routine with targets, rest and supersets', async () => {
    const t = await createTestRepos();
    const id = await t.repos.routines.saveTemplate(pushDay());
    const r = (await t.repos.routines.getTemplate(id))!;
    expect(r.name).toBe('Push A');
    expect(r.exercises.map((e) => e.name)).toEqual([
      'Barbell Bench Press',
      'Dumbbell Lateral Raise',
      'Triceps Pushdown',
    ]);
    expect(r.exercises[0]).toMatchObject({ restSeconds: 180, instructions: 'Pause first rep' });
    expect(r.exercises[0]!.sets[0]).toMatchObject({
      targetRepsMin: 5,
      targetRepsMax: 8,
      targetWeightKg: 80,
    });
    expect(r.exercises[1]!.supersetGroupId).not.toBeNull();
    expect(r.exercises[1]!.supersetGroupId).toBe(r.exercises[2]!.supersetGroupId);
    expect(r.exercises[0]!.supersetGroupId).toBeNull();
  });

  it('edits: reorders, removes and adds without leaving orphans', async () => {
    const t = await createTestRepos();
    const id = await t.repos.routines.saveTemplate(pushDay());
    const r = (await t.repos.routines.getTemplate(id))!;
    await t.repos.routines.saveTemplate({
      id,
      name: 'Push A (edited)',
      programId: null,
      dayLabel: null,
      notes: null,
      exercises: [
        { ...r.exercises[2]!, supersetGroupId: null, sets: r.exercises[2]!.sets.slice(0, 2) },
        {
          ...r.exercises[0]!,
          sets: [
            ...r.exercises[0]!.sets,
            { ...emptyTemplateSet(), targetRepsMin: 3, targetRepsMax: 3 },
          ],
        },
      ],
    });
    const after = (await t.repos.routines.getTemplate(id))!;
    expect(after.name).toBe('Push A (edited)');
    expect(after.exercises.map((e) => e.name)).toEqual(['Triceps Pushdown', 'Barbell Bench Press']);
    expect(after.exercises[0]!.id).toBe(r.exercises[2]!.id); // same row kept
    expect(after.exercises[0]!.sets).toHaveLength(2);
    expect(after.exercises[1]!.sets).toHaveLength(4);
    const liveRows = t.sqlite
      .prepare(
        'select count(*) n from workout_template_exercises where template_id = ? and deleted_at is null',
      )
      .get(id) as { n: number };
    expect(liveRows.n).toBe(2);
  });

  it('ungroups a superset member left on its own', async () => {
    const t = await createTestRepos();
    const draft = pushDay();
    draft.exercises = [draft.exercises[0]!, draft.exercises[1]!]; // only one 'ss' member
    const id = await t.repos.routines.saveTemplate(draft);
    expect((await t.repos.routines.getTemplate(id))!.exercises[1]!.supersetGroupId).toBeNull();
  });

  it('validates', async () => {
    const t = await createTestRepos();
    await expect(t.repos.routines.saveTemplate({ ...pushDay(), name: ' ' })).rejects.toThrow(
      'name',
    );
    await expect(t.repos.routines.saveTemplate({ ...pushDay(), exercises: [] })).rejects.toThrow(
      'at least one exercise',
    );
    const bad = pushDay();
    bad.exercises[0]!.sets = [{ ...emptyTemplateSet(), targetRepsMin: 12, targetRepsMax: 8 }];
    await expect(t.repos.routines.saveTemplate(bad)).rejects.toThrow('Minimum reps');
    const unknown = pushDay();
    unknown.exercises[0]!.exerciseId = 'missing';
    await expect(t.repos.routines.saveTemplate(unknown)).rejects.toThrow('no longer exists');
    await expect(t.repos.routines.saveTemplate({ ...pushDay(), id: 'ghost' })).rejects.toThrow(
      NotFoundError,
    );
  });

  it('duplicates, lists, moves and deletes routines', async () => {
    const t = await createTestRepos();
    const id = await t.repos.routines.saveTemplate(pushDay());
    const copy = await t.repos.routines.duplicateTemplate(id);
    const c = (await t.repos.routines.getTemplate(copy))!;
    expect(c.name).toBe('Push A (copy)');
    expect(c.exercises).toHaveLength(3);
    expect(c.exercises[1]!.supersetGroupId).toBe(c.exercises[2]!.supersetGroupId);
    expect(c.exercises[0]!.id).not.toBe((await t.repos.routines.getTemplate(id))!.exercises[0]!.id);

    const p = await t.repos.routines.createProgram({
      name: 'Upper/Lower',
      splitType: 'upper_lower',
    });
    await t.repos.routines.moveTemplate(copy, p);
    let list = await t.repos.routines.listTemplates();
    expect(list.find((x) => x.id === copy)).toMatchObject({ programId: p, exerciseCount: 3 });

    await t.repos.routines.deleteTemplate(id);
    list = await t.repos.routines.listTemplates();
    expect(list.map((x) => x.id)).toEqual([copy]);
    expect(await t.repos.routines.getTemplate(id)).toBeNull();
    const orphans = t.sqlite
      .prepare(
        `select count(*) n from workout_template_sets s join workout_template_exercises e on e.id = s.template_exercise_id
         where e.template_id = ? and s.deleted_at is null`,
      )
      .get(id) as { n: number };
    expect(orphans.n).toBe(0);
  });

  it('reports when a routine was last performed', async () => {
    const t = await createTestRepos();
    const id = await t.repos.routines.saveTemplate(pushDay());
    const s = await t.repos.sessions.start({ templateId: id });
    const view = (await t.repos.sessions.get(s))!;
    await t.repos.sessions.completeSet(view.exercises[0]!.sets[0]!.id, { weightKg: 80, reps: 5 });
    t.advance(60_000);
    await t.repos.sessions.finish(s);
    const list = await t.repos.routines.listTemplates();
    expect(list[0]!.lastPerformedAt).toBe(view.startedAt);
  });
});
