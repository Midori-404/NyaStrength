import { and, asc, eq, inArray, max, sql } from 'drizzle-orm';

import type { Equipment, LoadType, SetType, SplitType } from '@/core/domain/enums';
import {
  programInputSchema,
  templateDraftSchema,
  type ProgramInput,
  type TemplateDraft,
} from '@/core/domain/routine';
import { normaliseGroups } from '@/core/session/session';
import {
  exercises,
  workoutPrograms,
  workoutSessions,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from '@/db/schema';
import type { Queryable } from '@/db/types';
import { NotFoundError, ValidationError, fromZodIssues } from '@/lib/errors';
import { newId } from '@/lib/ids';
import { deleteStamp, insertStamp, updateStamp, type RepositoryContext } from './context';
import { live } from './shared';

export type ProgramView = {
  id: string;
  name: string;
  splitType: SplitType;
  notes: string | null;
  sortOrder: number;
};

export type TemplateSummary = {
  id: string;
  name: string;
  programId: string | null;
  dayLabel: string | null;
  sortOrder: number;
  exerciseCount: number;
  exerciseNames: string[];
  lastPerformedAt: number | null;
};

export type TemplateDetail = {
  id: string;
  name: string;
  programId: string | null;
  dayLabel: string | null;
  notes: string | null;
  exercises: {
    id: string;
    exerciseId: string;
    name: string;
    equipment: Equipment;
    loadType: LoadType;
    supersetGroupId: string | null;
    restSeconds: number | null;
    instructions: string | null;
    sets: {
      id: string;
      setType: SetType;
      targetRepsMin: number | null;
      targetRepsMax: number | null;
      targetWeightKg: number | null;
      targetDurationSeconds: number | null;
      targetRir: number | null;
      targetRpe: number | null;
    }[];
  }[];
};

const TABLES = [
  'workout_programs',
  'workout_templates',
  'workout_template_exercises',
  'workout_template_sets',
] as const;

async function loadTemplate(db: Queryable, id: string): Promise<TemplateDetail | null> {
  const t = await db
    .select()
    .from(workoutTemplates)
    .where(and(eq(workoutTemplates.id, id), live(workoutTemplates.deletedAt)))
    .get();
  if (!t) return null;
  const exRows = await db
    .select({
      id: workoutTemplateExercises.id,
      exerciseId: workoutTemplateExercises.exerciseId,
      name: exercises.name,
      equipment: exercises.equipment,
      loadType: exercises.loadType,
      supersetGroupId: workoutTemplateExercises.supersetGroupId,
      restSeconds: workoutTemplateExercises.restSeconds,
      instructions: workoutTemplateExercises.instructions,
    })
    .from(workoutTemplateExercises)
    .innerJoin(exercises, eq(exercises.id, workoutTemplateExercises.exerciseId))
    .where(
      and(eq(workoutTemplateExercises.templateId, id), live(workoutTemplateExercises.deletedAt)),
    )
    .orderBy(asc(workoutTemplateExercises.position))
    .all();
  const setRows = exRows.length
    ? await db
        .select()
        .from(workoutTemplateSets)
        .where(
          and(
            inArray(
              workoutTemplateSets.templateExerciseId,
              exRows.map((e) => e.id),
            ),
            live(workoutTemplateSets.deletedAt),
          ),
        )
        .orderBy(asc(workoutTemplateSets.position))
        .all()
    : [];
  return {
    id: t.id,
    name: t.name,
    programId: t.programId,
    dayLabel: t.dayLabel,
    notes: t.notes,
    exercises: exRows.map((e) => ({
      ...e,
      sets: setRows
        .filter((s) => s.templateExerciseId === e.id)
        .map((s) => ({
          id: s.id,
          setType: s.setType,
          targetRepsMin: s.targetRepsMin,
          targetRepsMax: s.targetRepsMax,
          targetWeightKg: s.targetWeightKg,
          targetDurationSeconds: s.targetDurationSeconds,
          targetRir: s.targetRir,
          targetRpe: s.targetRpe,
        })),
    })),
  };
}

async function softDeleteTemplateTree(db: Queryable, templateId: string, now: number) {
  const exIds = (
    await db
      .select({ id: workoutTemplateExercises.id })
      .from(workoutTemplateExercises)
      .where(
        and(
          eq(workoutTemplateExercises.templateId, templateId),
          live(workoutTemplateExercises.deletedAt),
        ),
      )
      .all()
  ).map((r) => r.id);
  if (exIds.length) {
    await db
      .update(workoutTemplateSets)
      .set(deleteStamp(now))
      .where(
        and(
          inArray(workoutTemplateSets.templateExerciseId, exIds),
          live(workoutTemplateSets.deletedAt),
        ),
      )
      .run();
    await db
      .update(workoutTemplateExercises)
      .set(deleteStamp(now))
      .where(inArray(workoutTemplateExercises.id, exIds))
      .run();
  }
}

async function assertProgram(db: Queryable, programId: string | null) {
  if (programId === null) return;
  const p = await db
    .select({ id: workoutPrograms.id })
    .from(workoutPrograms)
    .where(and(eq(workoutPrograms.id, programId), live(workoutPrograms.deletedAt)))
    .get();
  if (!p)
    throw new ValidationError('That program no longer exists', { programId: 'Unknown program' });
}

async function nextSortOrder(db: Queryable, programId: string | null): Promise<number> {
  const row = await db
    .select({ m: max(workoutTemplates.sortOrder) })
    .from(workoutTemplates)
    .where(
      and(
        live(workoutTemplates.deletedAt),
        programId === null
          ? sql`${workoutTemplates.programId} is null`
          : eq(workoutTemplates.programId, programId),
      ),
    )
    .get();
  return (row?.m ?? -1) + 1;
}

export function createRoutineRepository(ctx: RepositoryContext) {
  const api = {
    listPrograms(): Promise<ProgramView[]> {
      return ctx.gate.read((db) =>
        db
          .select({
            id: workoutPrograms.id,
            name: workoutPrograms.name,
            splitType: workoutPrograms.splitType,
            notes: workoutPrograms.notes,
            sortOrder: workoutPrograms.sortOrder,
          })
          .from(workoutPrograms)
          .where(live(workoutPrograms.deletedAt))
          .orderBy(asc(workoutPrograms.sortOrder), asc(workoutPrograms.createdAt))
          .all(),
      );
    },

    async createProgram(input: ProgramInput): Promise<string> {
      const parsed = programInputSchema.safeParse(input);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const id = newId();
      await ctx.gate.write(async (tx) => {
        const row = await tx
          .select({ m: max(workoutPrograms.sortOrder) })
          .from(workoutPrograms)
          .where(live(workoutPrograms.deletedAt))
          .get();
        await tx
          .insert(workoutPrograms)
          .values({
            id,
            name: parsed.data.name,
            splitType: parsed.data.splitType,
            notes: parsed.data.notes ?? null,
            sortOrder: (row?.m ?? -1) + 1,
            ...insertStamp(ctx.now()),
          })
          .run();
      });
      ctx.bus.emit(['workout_programs']);
      return id;
    },

    async updateProgram(id: string, input: ProgramInput): Promise<void> {
      const parsed = programInputSchema.safeParse(input);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      await ctx.gate.write(async (tx) => {
        await assertProgram(tx, id);
        await tx
          .update(workoutPrograms)
          .set({
            name: parsed.data.name,
            splitType: parsed.data.splitType,
            notes: parsed.data.notes ?? null,
            ...updateStamp(ctx.now()),
          })
          .where(eq(workoutPrograms.id, id))
          .run();
      });
      ctx.bus.emit(['workout_programs']);
    },

    /** Deletes a program; its routines are kept and become ungrouped. */
    async deleteProgram(id: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        await assertProgram(tx, id);
        const now = ctx.now();
        await tx
          .update(workoutTemplates)
          .set({ programId: null, ...updateStamp(now) })
          .where(and(eq(workoutTemplates.programId, id), live(workoutTemplates.deletedAt)))
          .run();
        await tx
          .update(workoutPrograms)
          .set(deleteStamp(now))
          .where(eq(workoutPrograms.id, id))
          .run();
      });
      ctx.bus.emit(['workout_programs', 'workout_templates']);
    },

    listTemplates(): Promise<TemplateSummary[]> {
      return ctx.gate.read(async (db) => {
        const templates = await db
          .select()
          .from(workoutTemplates)
          .where(live(workoutTemplates.deletedAt))
          .orderBy(asc(workoutTemplates.sortOrder), asc(workoutTemplates.createdAt))
          .all();
        if (templates.length === 0) return [];
        const ids = templates.map((t) => t.id);
        const exRows = await db
          .select({ templateId: workoutTemplateExercises.templateId, name: exercises.name })
          .from(workoutTemplateExercises)
          .innerJoin(exercises, eq(exercises.id, workoutTemplateExercises.exerciseId))
          .where(
            and(
              inArray(workoutTemplateExercises.templateId, ids),
              live(workoutTemplateExercises.deletedAt),
            ),
          )
          .orderBy(asc(workoutTemplateExercises.position))
          .all();
        const lastRows = await db
          .select({ templateId: workoutSessions.templateId, last: max(workoutSessions.startedAt) })
          .from(workoutSessions)
          .where(
            and(
              inArray(workoutSessions.templateId, ids),
              eq(workoutSessions.status, 'completed'),
              live(workoutSessions.deletedAt),
            ),
          )
          .groupBy(workoutSessions.templateId)
          .all();
        const last = new Map(lastRows.map((r) => [r.templateId, r.last]));
        return templates.map((t) => {
          const names = exRows.filter((e) => e.templateId === t.id).map((e) => e.name);
          return {
            id: t.id,
            name: t.name,
            programId: t.programId,
            dayLabel: t.dayLabel,
            sortOrder: t.sortOrder,
            exerciseCount: names.length,
            exerciseNames: names,
            lastPerformedAt: last.get(t.id) ?? null,
          };
        });
      });
    },

    getTemplate(id: string): Promise<TemplateDetail | null> {
      return ctx.gate.read((db) => loadTemplate(db, id));
    },

    /**
     * Saves a whole routine (create or update) atomically. Rows missing from the draft are
     * soft-deleted; superset groups are normalised (contiguous, 2+ members).
     */
    async saveTemplate(draft: TemplateDraft): Promise<string> {
      const parsed = templateDraftSchema.safeParse(draft);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const data = parsed.data;
      const templateId = data.id ?? newId();
      await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        await assertProgram(tx, data.programId);

        const exerciseIds = [...new Set(data.exercises.map((e) => e.exerciseId))];
        const known = await tx
          .select({ id: exercises.id })
          .from(exercises)
          .where(and(inArray(exercises.id, exerciseIds), live(exercises.deletedAt)))
          .all();
        if (known.length !== exerciseIds.length) {
          throw new ValidationError('One of the exercises no longer exists');
        }

        const existing = data.id
          ? await tx
              .select()
              .from(workoutTemplates)
              .where(and(eq(workoutTemplates.id, data.id), live(workoutTemplates.deletedAt)))
              .get()
          : undefined;
        if (data.id && !existing) throw new NotFoundError('Routine', data.id);

        if (existing) {
          const moved = existing.programId !== data.programId;
          await tx
            .update(workoutTemplates)
            .set({
              name: data.name,
              programId: data.programId,
              dayLabel: data.dayLabel || null,
              notes: data.notes || null,
              sortOrder: moved ? await nextSortOrder(tx, data.programId) : existing.sortOrder,
              ...updateStamp(now),
            })
            .where(eq(workoutTemplates.id, templateId))
            .run();
        } else {
          await tx
            .insert(workoutTemplates)
            .values({
              id: templateId,
              name: data.name,
              programId: data.programId,
              dayLabel: data.dayLabel || null,
              notes: data.notes || null,
              sortOrder: await nextSortOrder(tx, data.programId),
              ...insertStamp(now),
            })
            .run();
        }

        // Existing children, to diff against the draft.
        const oldExercises = await tx
          .select({ id: workoutTemplateExercises.id })
          .from(workoutTemplateExercises)
          .where(
            and(
              eq(workoutTemplateExercises.templateId, templateId),
              live(workoutTemplateExercises.deletedAt),
            ),
          )
          .all();
        const oldExerciseIds = new Set(oldExercises.map((e) => e.id));
        const oldSets = oldExercises.length
          ? await tx
              .select({
                id: workoutTemplateSets.id,
                parent: workoutTemplateSets.templateExerciseId,
              })
              .from(workoutTemplateSets)
              .where(
                and(
                  inArray(
                    workoutTemplateSets.templateExerciseId,
                    oldExercises.map((e) => e.id),
                  ),
                  live(workoutTemplateSets.deletedAt),
                ),
              )
              .all()
          : [];
        const oldSetIds = new Set(oldSets.map((s) => s.id));

        const groups = normaliseGroups(
          data.exercises.map((e, i) => ({
            id: e.id ?? `new-${i}`,
            supersetGroupId: e.supersetGroupId,
          })),
        );
        const keptExercises = new Set<string>();
        const keptSets = new Set<string>();

        for (const [position, ex] of data.exercises.entries()) {
          const exId = ex.id && oldExerciseIds.has(ex.id) ? ex.id : newId();
          keptExercises.add(exId);
          const values = {
            exerciseId: ex.exerciseId,
            position,
            supersetGroupId: groups[position] ?? null,
            restSeconds: ex.restSeconds,
            instructions: ex.instructions || null,
          };
          if (oldExerciseIds.has(exId)) {
            await tx
              .update(workoutTemplateExercises)
              .set({ ...values, ...updateStamp(now) })
              .where(eq(workoutTemplateExercises.id, exId))
              .run();
          } else {
            await tx
              .insert(workoutTemplateExercises)
              .values({ id: exId, templateId, ...values, ...insertStamp(now) })
              .run();
          }
          for (const [setPosition, set] of ex.sets.entries()) {
            const setId = set.id && oldSetIds.has(set.id) ? set.id : newId();
            keptSets.add(setId);
            const setValues = {
              templateExerciseId: exId,
              position: setPosition,
              setType: set.setType,
              targetRepsMin: set.targetRepsMin,
              targetRepsMax: set.targetRepsMax,
              targetWeightKg: set.targetWeightKg,
              targetDurationSeconds: set.targetDurationSeconds,
              targetRir: set.targetRir,
              targetRpe: set.targetRpe,
            };
            if (oldSetIds.has(setId)) {
              await tx
                .update(workoutTemplateSets)
                .set({ ...setValues, ...updateStamp(now) })
                .where(eq(workoutTemplateSets.id, setId))
                .run();
            } else {
              await tx
                .insert(workoutTemplateSets)
                .values({ id: setId, ...setValues, ...insertStamp(now) })
                .run();
            }
          }
        }

        const removedSets = oldSets.filter((s) => !keptSets.has(s.id)).map((s) => s.id);
        if (removedSets.length) {
          await tx
            .update(workoutTemplateSets)
            .set(deleteStamp(now))
            .where(inArray(workoutTemplateSets.id, removedSets))
            .run();
        }
        const removedExercises = [...oldExerciseIds].filter((id) => !keptExercises.has(id));
        if (removedExercises.length) {
          await tx
            .update(workoutTemplateExercises)
            .set(deleteStamp(now))
            .where(inArray(workoutTemplateExercises.id, removedExercises))
            .run();
        }
      });
      ctx.bus.emit([...TABLES]);
      return templateId;
    },

    async duplicateTemplate(id: string): Promise<string> {
      const source = await api.getTemplate(id);
      if (!source) throw new NotFoundError('Routine', id);
      const groupMap = new Map<string, string>();
      return api.saveTemplate({
        name: `${source.name} (copy)`.slice(0, 100),
        programId: source.programId,
        dayLabel: source.dayLabel,
        notes: source.notes,
        exercises: source.exercises.map((e) => {
          let group: string | null = null;
          if (e.supersetGroupId) {
            group = groupMap.get(e.supersetGroupId) ?? newId();
            groupMap.set(e.supersetGroupId, group);
          }
          return {
            exerciseId: e.exerciseId,
            supersetGroupId: group,
            restSeconds: e.restSeconds,
            instructions: e.instructions,
            sets: e.sets.map(({ id: _id, ...s }) => s),
          };
        }),
      });
    },

    async deleteTemplate(id: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        const t = await tx
          .select({ id: workoutTemplates.id })
          .from(workoutTemplates)
          .where(and(eq(workoutTemplates.id, id), live(workoutTemplates.deletedAt)))
          .get();
        if (!t) throw new NotFoundError('Routine', id);
        await softDeleteTemplateTree(tx, id, now);
        await tx
          .update(workoutTemplates)
          .set(deleteStamp(now))
          .where(eq(workoutTemplates.id, id))
          .run();
      });
      ctx.bus.emit([...TABLES]);
    },

    async moveTemplate(id: string, programId: string | null): Promise<void> {
      await ctx.gate.write(async (tx) => {
        await assertProgram(tx, programId);
        const sortOrder = await nextSortOrder(tx, programId);
        await tx
          .update(workoutTemplates)
          .set({ programId, sortOrder, ...updateStamp(ctx.now()) })
          .where(and(eq(workoutTemplates.id, id), live(workoutTemplates.deletedAt)))
          .run();
      });
      ctx.bus.emit(['workout_templates']);
    },
  };
  return api;
}

export type RoutineRepository = ReturnType<typeof createRoutineRepository>;
