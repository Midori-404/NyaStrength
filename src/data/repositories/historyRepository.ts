/**
 * Workout history: browsing (list, search, filters, calendar) and EDITING finished workouts.
 *
 * Every edit runs in one transaction that also recomputes the workout's cached totals and the
 * derived personal records / badges of the affected exercises, so history, totals and records
 * can never disagree.
 */
import { and, asc, desc, eq, gte, inArray, lte, sql, type SQL } from 'drizzle-orm';

import { setPatchSchema, type SetPatch } from '@/core/domain/workout';
import { elapsedMs } from '@/core/session/session';
import {
  exercises,
  workoutNotes,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from '@/db/schema';
import type { Queryable } from '@/db/types';
import { NotFoundError, ValidationError, fromZodIssues } from '@/lib/errors';
import { newId } from '@/lib/ids';
import type { TableName } from '../events';
import { deleteStamp, insertStamp, updateStamp, type RepositoryContext } from './context';
import { refreshDerived } from './recordsEngine';
import { recomputeSessionTotals } from './sessionRepository';
import { live } from './shared';

export type HistoryFilter = {
  search?: string;
  exerciseId?: string;
  from?: number;
  to?: number;
};

export type HistoryItem = {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number | null;
  durationMs: number;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  exerciseNames: string[];
  recordCount: number;
};

const TABLES: TableName[] = [
  'workout_sessions',
  'workout_session_exercises',
  'workout_sets',
  'workout_notes',
  'personal_records',
  'user_achievements',
];

function filterConditions(f: HistoryFilter): (SQL | undefined)[] {
  const c: (SQL | undefined)[] = [
    eq(workoutSessions.status, 'completed'),
    live(workoutSessions.deletedAt),
  ];
  if (f.from !== undefined) c.push(gte(workoutSessions.startedAt, f.from));
  if (f.to !== undefined) c.push(lte(workoutSessions.startedAt, f.to));
  if (f.exerciseId) {
    c.push(
      sql`exists (select 1 from workout_session_exercises se where se.session_id = "workout_sessions"."id" and se.deleted_at is null and se.exercise_id = ${f.exerciseId})`,
    );
  }
  for (const token of (f.search ?? '').toLowerCase().split(/\s+/).filter(Boolean).slice(0, 6)) {
    // Each word must match the workout name OR one of its exercises.
    c.push(
      sql`(instr(lower("workout_sessions"."name"), ${token}) > 0 or exists (
        select 1 from workout_session_exercises se join exercises e on e.id = se.exercise_id
        where se.session_id = "workout_sessions"."id" and se.deleted_at is null and instr(lower(e.name), ${token}) > 0))`,
    );
  }
  return c;
}

async function requireCompleted(db: Queryable, sessionId: string) {
  const s = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.id, sessionId), live(workoutSessions.deletedAt)))
    .get();
  if (!s) throw new NotFoundError('Workout', sessionId);
  if (s.status !== 'completed')
    throw new ValidationError('Edit an unfinished workout from the workout screen');
  return s;
}

async function requireHistoryExercise(db: Queryable, sessionExerciseId: string) {
  const se = await db
    .select({
      id: workoutSessionExercises.id,
      sessionId: workoutSessionExercises.sessionId,
      exerciseId: workoutSessionExercises.exerciseId,
      loadType: exercises.loadType,
    })
    .from(workoutSessionExercises)
    .innerJoin(exercises, eq(exercises.id, workoutSessionExercises.exerciseId))
    .where(
      and(
        eq(workoutSessionExercises.id, sessionExerciseId),
        live(workoutSessionExercises.deletedAt),
      ),
    )
    .get();
  if (!se) throw new NotFoundError('Exercise in workout', sessionExerciseId);
  const session = await requireCompleted(db, se.sessionId);
  return { ...se, session };
}

type FullSet = {
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
};

/** A logged set in history must hold what its exercise type needs. */
function assertComplete(loadType: string, v: FullSet) {
  if (loadType === 'duration') {
    if (!v.durationSeconds || v.durationSeconds < 1)
      throw new ValidationError('Enter the duration', { durationSeconds: 'Required' });
    return;
  }
  if ((loadType === 'weight_reps' || loadType === 'assisted_bodyweight') && v.weightKg === null) {
    throw new ValidationError('Enter the weight', { weightKg: 'Required' });
  }
  if (v.reps === null || v.reps < 1)
    throw new ValidationError('Enter at least 1 rep', { reps: 'Required' });
}

async function renumber(db: Queryable, sessionExerciseId: string, now: number) {
  const rows = await db
    .select({ id: workoutSets.id, position: workoutSets.position })
    .from(workoutSets)
    .where(and(eq(workoutSets.sessionExerciseId, sessionExerciseId), live(workoutSets.deletedAt)))
    .orderBy(asc(workoutSets.position))
    .all();
  for (const [i, r] of rows.entries()) {
    if (r.position !== i) {
      await db
        .update(workoutSets)
        .set({ position: i, ...updateStamp(now) })
        .where(eq(workoutSets.id, r.id))
        .run();
    }
  }
}

export function createHistoryRepository(ctx: RepositoryContext) {
  /** Runs an edit, then refreshes totals and derived records in the same transaction. */
  const edit = async (
    sessionId: string | ((tx: Queryable) => Promise<string>),
    task: (tx: Queryable, now: number) => Promise<string[] | void>,
  ) => {
    await ctx.gate.write(async (tx) => {
      const now = ctx.now();
      const sid = typeof sessionId === 'string' ? sessionId : await sessionId(tx);
      const touched = (await task(tx, now)) ?? [];
      await recomputeSessionTotals(tx, sid, now);
      const exerciseIds = (
        await tx
          .select({ id: workoutSessionExercises.exerciseId })
          .from(workoutSessionExercises)
          .where(eq(workoutSessionExercises.sessionId, sid))
          .all()
      ).map((r) => r.id);
      await refreshDerived(tx, [...exerciseIds, ...touched], now);
    });
    ctx.bus.emit(TABLES);
  };

  const api = {
    list(filter: HistoryFilter = {}, page = { limit: 30, offset: 0 }): Promise<HistoryItem[]> {
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select({
            id: workoutSessions.id,
            name: workoutSessions.name,
            startedAt: workoutSessions.startedAt,
            endedAt: workoutSessions.endedAt,
            pausedAt: workoutSessions.pausedAt,
            totalPausedMs: workoutSessions.totalPausedMs,
            totalVolumeKg: workoutSessions.totalVolumeKg,
            totalSets: workoutSessions.totalSets,
            totalReps: workoutSessions.totalReps,
            exerciseNames: sql<string | null>`(select group_concat(name, '|') from (
              select e.name as name from workout_session_exercises se join exercises e on e.id = se.exercise_id
              where se.session_id = "workout_sessions"."id" and se.deleted_at is null order by se.position))`,
            recordCount: sql<number>`(select count(*) from personal_records pr where pr.session_id = "workout_sessions"."id" and pr.deleted_at is null)`,
          })
          .from(workoutSessions)
          .where(and(...filterConditions(filter)))
          .orderBy(desc(workoutSessions.startedAt))
          .limit(page.limit)
          .offset(page.offset)
          .all();
        return rows.map((r) => ({
          id: r.id,
          name: r.name,
          startedAt: r.startedAt,
          endedAt: r.endedAt,
          durationMs: elapsedMs(r, r.endedAt ?? r.startedAt),
          totalVolumeKg: r.totalVolumeKg,
          totalSets: r.totalSets,
          totalReps: r.totalReps,
          exerciseNames: r.exerciseNames ? r.exerciseNames.split('|') : [],
          recordCount: Number(r.recordCount),
        }));
      });
    },

    /** Completed workouts between two instants (calendar months, custom ranges). */
    between(from: number, to: number): Promise<HistoryItem[]> {
      return api.list({ from, to }, { limit: 1000, offset: 0 });
    },

    // ---- Editing finished workouts ----

    async updateSet(setId: string, patch: SetPatch): Promise<void> {
      const parsed = setPatchSchema.safeParse(patch);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      let sessionId = '';
      await edit(
        async (tx) => {
          const set = await tx
            .select()
            .from(workoutSets)
            .where(and(eq(workoutSets.id, setId), live(workoutSets.deletedAt)))
            .get();
          if (!set) throw new NotFoundError('Set', setId);
          const se = await requireHistoryExercise(tx, set.sessionExerciseId);
          assertComplete(se.loadType, { ...set, ...parsed.data });
          sessionId = se.sessionId;
          return sessionId;
        },
        async (tx, now) => {
          await tx
            .update(workoutSets)
            .set({ ...parsed.data, ...updateStamp(now) })
            .where(eq(workoutSets.id, setId))
            .run();
        },
      );
    },

    async addSet(sessionExerciseId: string, values: SetPatch): Promise<string> {
      const parsed = setPatchSchema.safeParse(values);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const id = newId();
      await edit(
        async (tx) => {
          const se = await requireHistoryExercise(tx, sessionExerciseId);
          assertComplete(se.loadType, {
            weightKg: parsed.data.weightKg ?? null,
            reps: parsed.data.reps ?? null,
            durationSeconds: parsed.data.durationSeconds ?? null,
          });
          return se.sessionId;
        },
        async (tx, now) => {
          const se = await requireHistoryExercise(tx, sessionExerciseId);
          const last = await tx
            .select({ p: sql<number>`max(${workoutSets.position})` })
            .from(workoutSets)
            .where(
              and(
                eq(workoutSets.sessionExerciseId, sessionExerciseId),
                live(workoutSets.deletedAt),
              ),
            )
            .get();
          await tx
            .insert(workoutSets)
            .values({
              id,
              sessionExerciseId,
              position: (last?.p ?? -1) + 1,
              setType: parsed.data.setType ?? 'working',
              weightKg: parsed.data.weightKg ?? null,
              reps: parsed.data.reps ?? null,
              durationSeconds: parsed.data.durationSeconds ?? null,
              rir: parsed.data.rir ?? null,
              rpe: parsed.data.rpe ?? null,
              isCompleted: true,
              completedAt: se.session.endedAt ?? now,
              ...insertStamp(now),
            })
            .run();
          await tx
            .update(workoutSessionExercises)
            .set({ skipped: false, ...updateStamp(now) })
            .where(eq(workoutSessionExercises.id, sessionExerciseId))
            .run();
        },
      );
      return id;
    },

    async deleteSet(setId: string): Promise<void> {
      await edit(
        async (tx) => {
          const set = await tx
            .select()
            .from(workoutSets)
            .where(and(eq(workoutSets.id, setId), live(workoutSets.deletedAt)))
            .get();
          if (!set) throw new NotFoundError('Set', setId);
          return (await requireHistoryExercise(tx, set.sessionExerciseId)).sessionId;
        },
        async (tx, now) => {
          const set = (await tx.select().from(workoutSets).where(eq(workoutSets.id, setId)).get())!;
          await tx.update(workoutSets).set(deleteStamp(now)).where(eq(workoutSets.id, setId)).run();
          await renumber(tx, set.sessionExerciseId, now);
          const left = await tx
            .select({ n: sql<number>`count(*)` })
            .from(workoutSets)
            .where(
              and(
                eq(workoutSets.sessionExerciseId, set.sessionExerciseId),
                live(workoutSets.deletedAt),
              ),
            )
            .get();
          if (Number(left?.n ?? 0) === 0) {
            // No sets left: keep the exercise as a "skipped" record rather than an empty one.
            await tx
              .update(workoutSessionExercises)
              .set({ skipped: true, ...updateStamp(now) })
              .where(eq(workoutSessionExercises.id, set.sessionExerciseId))
              .run();
          }
        },
      );
    },

    async addExercises(sessionId: string, exerciseIds: readonly string[]): Promise<string[]> {
      const created: string[] = [];
      await edit(sessionId, async (tx, now) => {
        await requireCompleted(tx, sessionId);
        const known = await tx
          .select({ id: exercises.id })
          .from(exercises)
          .where(and(inArray(exercises.id, [...exerciseIds]), live(exercises.deletedAt)))
          .all();
        if (known.length !== new Set(exerciseIds).size)
          throw new ValidationError('One of the exercises no longer exists');
        const max = await tx
          .select({ p: sql<number>`max(${workoutSessionExercises.position})` })
          .from(workoutSessionExercises)
          .where(
            and(
              eq(workoutSessionExercises.sessionId, sessionId),
              live(workoutSessionExercises.deletedAt),
            ),
          )
          .get();
        let position = (max?.p ?? -1) + 1;
        for (const exerciseId of exerciseIds) {
          const id = newId();
          created.push(id);
          // Added without sets; it is marked skipped until a set is logged so totals stay honest.
          await tx
            .insert(workoutSessionExercises)
            .values({
              id,
              sessionId,
              exerciseId,
              position: position++,
              skipped: true,
              ...insertStamp(now),
            })
            .run();
        }
      });
      return created;
    },

    async deleteExercise(sessionExerciseId: string): Promise<void> {
      let removedExerciseId = '';
      await edit(
        async (tx) => {
          const se = await requireHistoryExercise(tx, sessionExerciseId);
          removedExerciseId = se.exerciseId;
          return se.sessionId;
        },
        async (tx, now) => {
          await tx
            .update(workoutSets)
            .set(deleteStamp(now))
            .where(
              and(
                eq(workoutSets.sessionExerciseId, sessionExerciseId),
                live(workoutSets.deletedAt),
              ),
            )
            .run();
          await tx
            .update(workoutNotes)
            .set(deleteStamp(now))
            .where(
              and(
                eq(workoutNotes.sessionExerciseId, sessionExerciseId),
                live(workoutNotes.deletedAt),
              ),
            )
            .run();
          await tx
            .update(workoutSessionExercises)
            .set(deleteStamp(now))
            .where(eq(workoutSessionExercises.id, sessionExerciseId))
            .run();
          return [removedExerciseId];
        },
      );
    },

    /** Changes when the workout happened. Paused time is kept but never exceeds the duration. */
    async updateTimes(sessionId: string, startedAt: number, endedAt: number): Promise<void> {
      if (!Number.isFinite(startedAt) || !Number.isFinite(endedAt) || endedAt < startedAt) {
        throw new ValidationError('The end time must be after the start time');
      }
      if (endedAt - startedAt > 24 * 3_600_000)
        throw new ValidationError('A workout cannot last more than 24 hours');
      if (startedAt > ctx.now() + 60_000)
        throw new ValidationError('A finished workout cannot start in the future');
      await edit(sessionId, async (tx, now) => {
        const s = await requireCompleted(tx, sessionId);
        await tx
          .update(workoutSessions)
          .set({
            startedAt,
            endedAt,
            totalPausedMs: Math.min(s.totalPausedMs, endedAt - startedAt),
            ...updateStamp(now),
          })
          .where(eq(workoutSessions.id, sessionId))
          .run();
      });
    },

    async deleteWorkout(sessionId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        await requireCompleted(tx, sessionId);
        const exRows = await tx
          .select({
            id: workoutSessionExercises.id,
            exerciseId: workoutSessionExercises.exerciseId,
          })
          .from(workoutSessionExercises)
          .where(
            and(
              eq(workoutSessionExercises.sessionId, sessionId),
              live(workoutSessionExercises.deletedAt),
            ),
          )
          .all();
        if (exRows.length) {
          await tx
            .update(workoutSets)
            .set(deleteStamp(now))
            .where(
              and(
                inArray(
                  workoutSets.sessionExerciseId,
                  exRows.map((e) => e.id),
                ),
                live(workoutSets.deletedAt),
              ),
            )
            .run();
          await tx
            .update(workoutSessionExercises)
            .set(deleteStamp(now))
            .where(
              inArray(
                workoutSessionExercises.id,
                exRows.map((e) => e.id),
              ),
            )
            .run();
        }
        await tx
          .update(workoutNotes)
          .set(deleteStamp(now))
          .where(and(eq(workoutNotes.sessionId, sessionId), live(workoutNotes.deletedAt)))
          .run();
        await tx
          .update(workoutSessions)
          .set(deleteStamp(now))
          .where(eq(workoutSessions.id, sessionId))
          .run();
        await refreshDerived(
          tx,
          exRows.map((e) => e.exerciseId),
          now,
        );
      });
      ctx.bus.emit(TABLES);
    },
  };
  return api;
}

export type HistoryRepository = ReturnType<typeof createHistoryRepository>;
