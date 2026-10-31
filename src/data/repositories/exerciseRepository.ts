import { and, asc, desc, eq, inArray, isNotNull, isNull, or, sql, type SQL } from 'drizzle-orm';

import type {
  Equipment,
  ExerciseCategory,
  LoadType,
  MovementPattern,
  MuscleGroup,
  SetType,
} from '@/core/domain/enums';
import { exerciseInputSchema, type ExerciseInput } from '@/core/domain/exercise';
import {
  exerciseFavorites,
  exercises,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
} from '@/db/schema';
import type { Queryable } from '@/db/types';
import { builtinIds } from '@/lib/deterministicIds';
import { NotFoundError, ValidationError, fromZodIssues } from '@/lib/errors';
import { newId } from '@/lib/ids';
import { deleteStamp, insertStamp, updateStamp, type RepositoryContext } from './context';
import { live } from './shared';

export type ExerciseFilter = {
  search?: string;
  muscles?: readonly MuscleGroup[];
  equipment?: readonly Equipment[];
  favoritesOnly?: boolean;
  /** Only the user's own (custom) exercises. */
  customOnly?: boolean;
  /** Archived custom exercises are hidden unless requested. */
  includeArchived?: boolean;
};

export type ExerciseListItem = {
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  loadType: LoadType;
  isBuiltin: boolean;
  isFavorite: boolean;
  imageKey: string | null;
  archived: boolean;
};

export type ExerciseDetail = ExerciseListItem & {
  category: ExerciseCategory;
  movementPattern: MovementPattern;
  instructions: string[];
  isUnilateral: boolean;
  incrementKg: number | null;
};

export type ExerciseHistoryEntry = {
  sessionId: string;
  sessionName: string;
  startedAt: number;
  sets: {
    setType: SetType;
    weightKg: number | null;
    reps: number | null;
    durationSeconds: number | null;
    rir: number | null;
    rpe: number | null;
  }[];
};

/**
 * Correlated subqueries use explicitly QUALIFIED outer columns: in single-table selects drizzle
 * renders columns unqualified ("id"), which inside a subquery would bind to the inner table.
 */
const isFavoriteExpr = sql<number>`exists (select 1 from exercise_favorites f where f.exercise_id = "exercises"."id" and f.deleted_at is null)`;

const listColumns = {
  id: exercises.id,
  name: exercises.name,
  primaryMuscle: exercises.primaryMuscle,
  secondaryMuscles: exercises.secondaryMuscles,
  equipment: exercises.equipment,
  loadType: exercises.loadType,
  isBuiltin: exercises.isBuiltin,
  imageKey: exercises.imageKey,
  archivedAt: exercises.archivedAt,
  isFavorite: isFavoriteExpr,
};

type ListRow = {
  isFavorite: number;
  id: string;
  name: string;
  primaryMuscle: MuscleGroup;
  secondaryMuscles: MuscleGroup[];
  equipment: Equipment;
  loadType: LoadType;
  isBuiltin: boolean;
  imageKey: string | null;
  archivedAt: number | null;
};

function toListItem(row: ListRow): ExerciseListItem {
  return {
    id: row.id,
    name: row.name,
    primaryMuscle: row.primaryMuscle,
    secondaryMuscles: row.secondaryMuscles,
    equipment: row.equipment,
    loadType: row.loadType,
    isBuiltin: row.isBuiltin,
    imageKey: row.imageKey,
    archived: row.archivedAt !== null,
    isFavorite: Boolean(row.isFavorite),
  };
}

/** Each whitespace-separated token must appear somewhere in the name (case-insensitive). */
function searchCondition(search: string): SQL | undefined {
  const tokens = search.toLowerCase().split(/\s+/).filter(Boolean).slice(0, 8);
  if (tokens.length === 0) return undefined;
  return and(...tokens.map((t) => sql`instr(lower(${exercises.name}), ${t}) > 0`));
}

async function assertUniqueName(db: Queryable, name: string, exceptId?: string) {
  const clash = await db
    .select({ id: exercises.id })
    .from(exercises)
    .where(
      and(
        live(exercises.deletedAt),
        sql`lower(${exercises.name}) = ${name.toLowerCase()}`,
        exceptId ? sql`${exercises.id} <> ${exceptId}` : undefined,
      ),
    )
    .get();
  if (clash) {
    throw new ValidationError('An exercise with this name already exists', {
      name: 'An exercise with this name already exists',
    });
  }
}

function parseInput(input: ExerciseInput) {
  const parsed = exerciseInputSchema.safeParse(input);
  if (!parsed.success) throw fromZodIssues(parsed.error.issues);
  return parsed.data;
}

async function isReferenced(db: Queryable, exerciseId: string): Promise<boolean> {
  const inSession = await db
    .select({ id: workoutSessionExercises.id })
    .from(workoutSessionExercises)
    .where(
      and(
        eq(workoutSessionExercises.exerciseId, exerciseId),
        live(workoutSessionExercises.deletedAt),
      ),
    )
    .limit(1)
    .get();
  if (inSession) return true;
  const inTemplate = await db
    .select({ id: workoutTemplateExercises.id })
    .from(workoutTemplateExercises)
    .where(
      and(
        eq(workoutTemplateExercises.exerciseId, exerciseId),
        live(workoutTemplateExercises.deletedAt),
      ),
    )
    .limit(1)
    .get();
  return Boolean(inTemplate);
}

export function createExerciseRepository(ctx: RepositoryContext) {
  async function getCustom(db: Queryable, id: string) {
    const row = await db
      .select()
      .from(exercises)
      .where(and(eq(exercises.id, id), live(exercises.deletedAt)))
      .get();
    if (!row) throw new NotFoundError('Exercise', id);
    if (row.isBuiltin) throw new ValidationError('Built-in exercises cannot be changed');
    return row;
  }

  return {
    list(filter: ExerciseFilter = {}): Promise<ExerciseListItem[]> {
      const conditions: (SQL | undefined)[] = [live(exercises.deletedAt)];
      if (!filter.includeArchived) conditions.push(isNull(exercises.archivedAt));
      if (filter.search) conditions.push(searchCondition(filter.search));
      if (filter.muscles?.length) {
        // Match primary OR secondary muscle.
        conditions.push(
          or(
            inArray(exercises.primaryMuscle, [...filter.muscles]),
            ...filter.muscles.map(
              (m) =>
                sql`exists (select 1 from json_each("exercises"."secondary_muscles") j where j.value = ${m})`,
            ),
          ),
        );
      }
      if (filter.equipment?.length)
        conditions.push(inArray(exercises.equipment, [...filter.equipment]));
      if (filter.favoritesOnly) conditions.push(sql`${isFavoriteExpr} = 1`);
      if (filter.customOnly) conditions.push(eq(exercises.isBuiltin, false));
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select(listColumns)
          .from(exercises)
          .where(and(...conditions))
          .orderBy(
            ...(filter.muscles?.length
              ? // Primary-muscle matches first when filtering by muscle.
                [
                  sql`case when ${exercises.primaryMuscle} in (${sql.join(
                    filter.muscles.map((m) => sql`${m}`),
                    sql`, `,
                  )}) then 0 else 1 end`,
                ]
              : []),
            asc(sql`lower(${exercises.name})`),
          )
          .all();
        return (rows as ListRow[]).map(toListItem);
      });
    },

    async get(id: string): Promise<ExerciseDetail | null> {
      const row = await ctx.gate.read((db) =>
        db
          .select({
            ...listColumns,
            category: exercises.category,
            movementPattern: exercises.movementPattern,
            instructions: exercises.instructions,
            isUnilateral: exercises.isUnilateral,
            incrementKg: exercises.incrementKg,
          })
          .from(exercises)
          .where(and(eq(exercises.id, id), live(exercises.deletedAt)))
          .get(),
      );
      if (!row) return null;
      return {
        ...toListItem(row as ListRow),
        category: row.category,
        movementPattern: row.movementPattern,
        instructions: row.instructions,
        isUnilateral: row.isUnilateral,
        incrementKg: row.incrementKg,
      };
    },

    async create(input: ExerciseInput): Promise<string> {
      const data = parseInput(input);
      const id = newId();
      await ctx.gate.write(async (tx) => {
        await assertUniqueName(tx, data.name);
        await tx
          .insert(exercises)
          .values({
            id,
            isBuiltin: false,
            slug: `custom-${id}`,
            ...data,
            ...insertStamp(ctx.now()),
          })
          .run();
      });
      ctx.bus.emit(['exercises']);
      return id;
    },

    async update(id: string, input: ExerciseInput): Promise<void> {
      const data = parseInput(input);
      await ctx.gate.write(async (tx) => {
        await getCustom(tx, id);
        await assertUniqueName(tx, data.name, id);
        await tx
          .update(exercises)
          .set({ ...data, ...updateStamp(ctx.now()) })
          .where(eq(exercises.id, id))
          .run();
      });
      ctx.bus.emit(['exercises']);
    },

    /**
     * Removes a custom exercise. If any routine or workout uses it, it is ARCHIVED (hidden from
     * the library, history intact); otherwise it is deleted.
     */
    async remove(id: string): Promise<'archived' | 'deleted'> {
      const outcome = await ctx.gate.write(async (tx) => {
        await getCustom(tx, id);
        const now = ctx.now();
        if (await isReferenced(tx, id)) {
          await tx
            .update(exercises)
            .set({ archivedAt: now, ...updateStamp(now) })
            .where(eq(exercises.id, id))
            .run();
          return 'archived' as const;
        }
        await tx.update(exercises).set(deleteStamp(now)).where(eq(exercises.id, id)).run();
        await tx
          .update(exerciseFavorites)
          .set(deleteStamp(now))
          .where(and(eq(exerciseFavorites.exerciseId, id), live(exerciseFavorites.deletedAt)))
          .run();
        return 'deleted' as const;
      });
      ctx.bus.emit(['exercises', 'exercise_favorites']);
      return outcome;
    },

    async unarchive(id: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        await getCustom(tx, id);
        await tx
          .update(exercises)
          .set({ archivedAt: null, ...updateStamp(ctx.now()) })
          .where(eq(exercises.id, id))
          .run();
      });
      ctx.bus.emit(['exercises']);
    },

    /** Idempotent. The favourite row id is derived from the exercise id (no duplicates). */
    async setFavorite(exerciseId: string, favorite: boolean): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const exists = await tx
          .select({ id: exercises.id })
          .from(exercises)
          .where(and(eq(exercises.id, exerciseId), live(exercises.deletedAt)))
          .get();
        if (!exists) throw new NotFoundError('Exercise', exerciseId);
        const now = ctx.now();
        const id = builtinIds.favorite(exerciseId);
        if (favorite) {
          await tx
            .insert(exerciseFavorites)
            .values({ id, exerciseId, ...insertStamp(now) })
            .onConflictDoUpdate({
              target: exerciseFavorites.id,
              set: { deletedAt: null, ...updateStamp(now) },
            })
            .run();
        } else {
          await tx
            .update(exerciseFavorites)
            .set(deleteStamp(now))
            .where(and(eq(exerciseFavorites.id, id), live(exerciseFavorites.deletedAt)))
            .run();
        }
      });
      ctx.bus.emit(['exercise_favorites']);
    },

    /** Completed sessions containing this exercise, newest first, with their completed sets. */
    history(exerciseId: string, limit = 20): Promise<ExerciseHistoryEntry[]> {
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select({
            sessionId: workoutSessions.id,
            sessionName: workoutSessions.name,
            startedAt: workoutSessions.startedAt,
            sessionExerciseId: workoutSessionExercises.id,
            setType: workoutSets.setType,
            weightKg: workoutSets.weightKg,
            reps: workoutSets.reps,
            durationSeconds: workoutSets.durationSeconds,
            rir: workoutSets.rir,
            rpe: workoutSets.rpe,
          })
          .from(workoutSets)
          .innerJoin(
            workoutSessionExercises,
            eq(workoutSets.sessionExerciseId, workoutSessionExercises.id),
          )
          .innerJoin(workoutSessions, eq(workoutSessionExercises.sessionId, workoutSessions.id))
          .where(
            and(
              eq(workoutSessionExercises.exerciseId, exerciseId),
              eq(workoutSessions.status, 'completed'),
              live(workoutSessions.deletedAt),
              live(workoutSessionExercises.deletedAt),
              live(workoutSets.deletedAt),
              eq(workoutSets.isCompleted, true),
              isNotNull(workoutSets.completedAt),
            ),
          )
          .orderBy(
            desc(workoutSessions.startedAt),
            asc(workoutSessionExercises.position),
            asc(workoutSets.position),
          )
          .all();
        const entries: ExerciseHistoryEntry[] = [];
        const bySession = new Map<string, ExerciseHistoryEntry>();
        for (const r of rows) {
          let entry = bySession.get(r.sessionId);
          if (!entry) {
            if (entries.length >= limit) break;
            entry = {
              sessionId: r.sessionId,
              sessionName: r.sessionName,
              startedAt: r.startedAt,
              sets: [],
            };
            bySession.set(r.sessionId, entry);
            entries.push(entry);
          }
          entry.sets.push({
            setType: r.setType,
            weightKg: r.weightKg,
            reps: r.reps,
            durationSeconds: r.durationSeconds,
            rir: r.rir,
            rpe: r.rpe,
          });
        }
        return entries;
      });
    },
  };
}

export type ExerciseRepository = ReturnType<typeof createExerciseRepository>;
