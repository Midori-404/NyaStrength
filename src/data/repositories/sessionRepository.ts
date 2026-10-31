import { and, asc, desc, eq, inArray, max, sql } from 'drizzle-orm';

import type {
  Equipment,
  LoadType,
  MuscleGroup,
  NoteCategory,
  SessionStatus,
  SetType,
} from '@/core/domain/enums';
import {
  defaultWorkoutName,
  noteInputSchema,
  setPatchSchema,
  type NoteInput,
  type SetPatch,
} from '@/core/domain/workout';
import { elapsedMs, normaliseGroups, resumePatch, type PreviousSet } from '@/core/session/session';
import { exerciseTotals, sumTotals, type Totals } from '@/core/volume/volume';
import {
  bodyMetrics,
  exercises,
  workoutNotes,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from '@/db/schema';
import { BODY_WEIGHT_TYPE_ID } from '@/db/seed/builtins';
import type { Queryable } from '@/db/types';
import { NotFoundError, ValidationError, fromZodIssues } from '@/lib/errors';
import { newId } from '@/lib/ids';
import type { TableName } from '../events';
import { deleteStamp, insertStamp, updateStamp, type RepositoryContext } from './context';
import { ActiveSessionError, live } from './shared';

export type SessionSetView = {
  id: string;
  position: number;
  setType: SetType;
  weightKg: number | null;
  reps: number | null;
  durationSeconds: number | null;
  rir: number | null;
  rpe: number | null;
  isCompleted: boolean;
  completedAt: number | null;
  targetRepsMin: number | null;
  targetRepsMax: number | null;
  targetWeightKg: number | null;
};

export type NoteView = {
  id: string;
  sessionExerciseId: string | null;
  category: NoteCategory;
  body: string;
  createdAt: number;
};

export type SessionExerciseView = {
  id: string;
  exerciseId: string;
  name: string;
  equipment: Equipment;
  primaryMuscle: MuscleGroup;
  loadType: LoadType;
  incrementKg: number | null;
  position: number;
  supersetGroupId: string | null;
  restSeconds: number | null;
  skipped: boolean;
  startedAt: number | null;
  completedAt: number | null;
  templateExerciseId: string | null;
  sets: SessionSetView[];
  /** Completed sets of this exercise from the most recent earlier completed workout. */
  previous: PreviousSet[];
  notes: NoteView[];
};

export type SessionView = {
  id: string;
  name: string;
  templateId: string | null;
  status: SessionStatus;
  startedAt: number;
  endedAt: number | null;
  pausedAt: number | null;
  totalPausedMs: number;
  bodyweightKg: number | null;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  exercises: SessionExerciseView[];
  /** Notes about the whole workout (not tied to an exercise). */
  notes: NoteView[];
};

export type SessionListItem = {
  id: string;
  name: string;
  startedAt: number;
  endedAt: number | null;
  durationMs: number;
  totalVolumeKg: number;
  totalSets: number;
  totalReps: number;
  exerciseCount: number;
};

export type SessionSummary = SessionView & {
  durationMs: number;
  totals: Totals;
  exerciseTotals: Record<string, Totals>;
};

const SESSION_TABLES: TableName[] = [
  'workout_sessions',
  'workout_session_exercises',
  'workout_sets',
  'workout_notes',
];

const DEFAULT_NEW_SETS = 3;

// ---------------------------------------------------------------------------------------------
// Loading

async function previousPerformance(
  db: Queryable,
  exerciseIds: readonly string[],
  excludeSessionId: string | null,
): Promise<Map<string, PreviousSet[]>> {
  const result = new Map<string, PreviousSet[]>();
  if (exerciseIds.length === 0) return result;
  // Most recent completed session-exercise per exercise (SQLite returns the row of the max()).
  const latest = await db
    .select({
      exerciseId: workoutSessionExercises.exerciseId,
      sessionExerciseId: workoutSessionExercises.id,
      startedAt: max(workoutSessions.startedAt),
    })
    .from(workoutSessionExercises)
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
    .where(
      and(
        inArray(workoutSessionExercises.exerciseId, [...exerciseIds]),
        eq(workoutSessions.status, 'completed'),
        live(workoutSessions.deletedAt),
        live(workoutSessionExercises.deletedAt),
        excludeSessionId ? sql`${workoutSessions.id} <> ${excludeSessionId}` : undefined,
        // Outer column qualified explicitly (see exerciseRepository isFavoriteExpr).
        sql`exists (select 1 from workout_sets s where s.session_exercise_id = "workout_session_exercises"."id" and s.is_completed = 1 and s.deleted_at is null)`,
      ),
    )
    .groupBy(workoutSessionExercises.exerciseId)
    .all();
  if (latest.length === 0) return result;
  const sets = await db
    .select({
      sessionExerciseId: workoutSets.sessionExerciseId,
      weightKg: workoutSets.weightKg,
      reps: workoutSets.reps,
      durationSeconds: workoutSets.durationSeconds,
    })
    .from(workoutSets)
    .where(
      and(
        inArray(
          workoutSets.sessionExerciseId,
          latest.map((l) => l.sessionExerciseId),
        ),
        eq(workoutSets.isCompleted, true),
        live(workoutSets.deletedAt),
      ),
    )
    .orderBy(asc(workoutSets.position))
    .all();
  for (const l of latest) {
    result.set(
      l.exerciseId,
      sets
        .filter((s) => s.sessionExerciseId === l.sessionExerciseId)
        .map(({ weightKg, reps, durationSeconds }) => ({ weightKg, reps, durationSeconds })),
    );
  }
  return result;
}

async function loadSession(db: Queryable, sessionId: string): Promise<SessionView | null> {
  const s = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.id, sessionId), live(workoutSessions.deletedAt)))
    .get();
  if (!s) return null;
  const exRows = await db
    .select({
      id: workoutSessionExercises.id,
      exerciseId: workoutSessionExercises.exerciseId,
      name: exercises.name,
      equipment: exercises.equipment,
      primaryMuscle: exercises.primaryMuscle,
      loadType: exercises.loadType,
      incrementKg: exercises.incrementKg,
      position: workoutSessionExercises.position,
      supersetGroupId: workoutSessionExercises.supersetGroupId,
      restSeconds: workoutSessionExercises.restSeconds,
      skipped: workoutSessionExercises.skipped,
      startedAt: workoutSessionExercises.startedAt,
      completedAt: workoutSessionExercises.completedAt,
      templateExerciseId: workoutSessionExercises.templateExerciseId,
    })
    .from(workoutSessionExercises)
    .innerJoin(exercises, eq(exercises.id, workoutSessionExercises.exerciseId))
    .where(
      and(
        eq(workoutSessionExercises.sessionId, sessionId),
        live(workoutSessionExercises.deletedAt),
      ),
    )
    .orderBy(asc(workoutSessionExercises.position))
    .all();
  const exIds = exRows.map((e) => e.id);
  const setRows = exIds.length
    ? await db
        .select()
        .from(workoutSets)
        .where(and(inArray(workoutSets.sessionExerciseId, exIds), live(workoutSets.deletedAt)))
        .orderBy(asc(workoutSets.position))
        .all()
    : [];
  const noteRows = await db
    .select()
    .from(workoutNotes)
    .where(and(eq(workoutNotes.sessionId, sessionId), live(workoutNotes.deletedAt)))
    .orderBy(asc(workoutNotes.createdAt))
    .all();
  const previous = await previousPerformance(
    db,
    [...new Set(exRows.map((e) => e.exerciseId))],
    sessionId,
  );
  const toNote = (n: (typeof noteRows)[number]): NoteView => ({
    id: n.id,
    sessionExerciseId: n.sessionExerciseId,
    category: n.category,
    body: n.body,
    createdAt: n.createdAt,
  });

  return {
    id: s.id,
    name: s.name,
    templateId: s.templateId,
    status: s.status,
    startedAt: s.startedAt,
    endedAt: s.endedAt,
    pausedAt: s.pausedAt,
    totalPausedMs: s.totalPausedMs,
    bodyweightKg: s.bodyweightKg,
    totalVolumeKg: s.totalVolumeKg,
    totalSets: s.totalSets,
    totalReps: s.totalReps,
    exercises: exRows.map((e) => ({
      ...e,
      sets: setRows
        .filter((r) => r.sessionExerciseId === e.id)
        .map((r) => ({
          id: r.id,
          position: r.position,
          setType: r.setType,
          weightKg: r.weightKg,
          reps: r.reps,
          durationSeconds: r.durationSeconds,
          rir: r.rir,
          rpe: r.rpe,
          isCompleted: r.isCompleted,
          completedAt: r.completedAt,
          targetRepsMin: r.targetRepsMin,
          targetRepsMax: r.targetRepsMax,
          targetWeightKg: r.targetWeightKg,
        })),
      previous: previous.get(e.exerciseId) ?? [],
      notes: noteRows.filter((n) => n.sessionExerciseId === e.id).map(toNote),
    })),
    notes: noteRows.filter((n) => n.sessionExerciseId === null).map(toNote),
  };
}

async function findActiveId(db: Queryable): Promise<string | null> {
  const row = await db
    .select({ id: workoutSessions.id })
    .from(workoutSessions)
    .where(
      and(inArray(workoutSessions.status, ['active', 'paused']), live(workoutSessions.deletedAt)),
    )
    .orderBy(desc(workoutSessions.startedAt))
    .limit(1)
    .get();
  return row?.id ?? null;
}

// ---------------------------------------------------------------------------------------------
// Guards

type SessionRow = typeof workoutSessions.$inferSelect;

async function requireOpenSession(db: Queryable, sessionId: string): Promise<SessionRow> {
  const s = await db
    .select()
    .from(workoutSessions)
    .where(and(eq(workoutSessions.id, sessionId), live(workoutSessions.deletedAt)))
    .get();
  if (!s) throw new NotFoundError('Workout', sessionId);
  if (s.status === 'completed') throw new ValidationError('This workout is already finished');
  return s;
}

async function requireSessionExercise(db: Queryable, id: string) {
  const row = await db
    .select({
      id: workoutSessionExercises.id,
      sessionId: workoutSessionExercises.sessionId,
      exerciseId: workoutSessionExercises.exerciseId,
      position: workoutSessionExercises.position,
      supersetGroupId: workoutSessionExercises.supersetGroupId,
      loadType: exercises.loadType,
    })
    .from(workoutSessionExercises)
    .innerJoin(exercises, eq(exercises.id, workoutSessionExercises.exerciseId))
    .where(and(eq(workoutSessionExercises.id, id), live(workoutSessionExercises.deletedAt)))
    .get();
  if (!row) throw new NotFoundError('Exercise in workout', id);
  const session = await requireOpenSession(db, row.sessionId);
  return { ...row, session };
}

async function requireSet(db: Queryable, setId: string) {
  const set = await db
    .select()
    .from(workoutSets)
    .where(and(eq(workoutSets.id, setId), live(workoutSets.deletedAt)))
    .get();
  if (!set) throw new NotFoundError('Set', setId);
  const parent = await requireSessionExercise(db, set.sessionExerciseId);
  return { set, parent };
}

async function liveExercisesOf(db: Queryable, sessionId: string) {
  return db
    .select({
      id: workoutSessionExercises.id,
      supersetGroupId: workoutSessionExercises.supersetGroupId,
      position: workoutSessionExercises.position,
    })
    .from(workoutSessionExercises)
    .where(
      and(
        eq(workoutSessionExercises.sessionId, sessionId),
        live(workoutSessionExercises.deletedAt),
      ),
    )
    .orderBy(asc(workoutSessionExercises.position))
    .all();
}

/** Rewrites positions 0..n-1 in the given order and normalises superset groups. */
async function writeExerciseOrder(
  db: Queryable,
  ordered: { id: string; supersetGroupId: string | null; position: number }[],
  now: number,
) {
  const groups = normaliseGroups(ordered);
  for (const [position, e] of ordered.entries()) {
    const group = groups[position] ?? null;
    if (e.position !== position || e.supersetGroupId !== group) {
      await db
        .update(workoutSessionExercises)
        .set({ position, supersetGroupId: group, ...updateStamp(now) })
        .where(eq(workoutSessionExercises.id, e.id))
        .run();
    }
  }
}

async function renumberSets(db: Queryable, sessionExerciseId: string, now: number) {
  const rows = await db
    .select({ id: workoutSets.id, position: workoutSets.position })
    .from(workoutSets)
    .where(and(eq(workoutSets.sessionExerciseId, sessionExerciseId), live(workoutSets.deletedAt)))
    .orderBy(asc(workoutSets.position))
    .all();
  for (const [position, r] of rows.entries()) {
    if (r.position !== position) {
      await db
        .update(workoutSets)
        .set({ position, ...updateStamp(now) })
        .where(eq(workoutSets.id, r.id))
        .run();
    }
  }
}

async function latestBodyweight(db: Queryable): Promise<number | null> {
  const row = await db
    .select({ value: bodyMetrics.value })
    .from(bodyMetrics)
    .where(and(eq(bodyMetrics.typeId, BODY_WEIGHT_TYPE_ID), live(bodyMetrics.deletedAt)))
    .orderBy(desc(bodyMetrics.measuredAt))
    .limit(1)
    .get();
  return row?.value ?? null;
}

/** Fold an ongoing pause into the session (used when the user logs a set while paused). */
async function ensureRunning(db: Queryable, s: SessionRow, now: number) {
  if (s.status !== 'paused') return;
  await db
    .update(workoutSessions)
    .set({ status: 'active', ...resumePatch(s, now), ...updateStamp(now) })
    .where(eq(workoutSessions.id, s.id))
    .run();
}

function requiredValues(loadType: LoadType) {
  return {
    weight: loadType === 'weight_reps' || loadType === 'assisted_bodyweight',
    reps: loadType !== 'duration',
    duration: loadType === 'duration',
  };
}

function computeTotals(view: SessionView) {
  const per: Record<string, Totals> = {};
  for (const e of view.exercises) per[e.id] = exerciseTotals(e.sets, e.loadType, view.bodyweightKg);
  return { per, total: sumTotals(Object.values(per)) };
}

// ---------------------------------------------------------------------------------------------

export function createSessionRepository(ctx: RepositoryContext) {
  const emit = () => ctx.bus.emit(SESSION_TABLES);

  async function insertSets(
    db: Queryable,
    sessionExerciseId: string,
    sets: {
      setType: SetType;
      targetRepsMin: number | null;
      targetRepsMax: number | null;
      targetWeightKg: number | null;
    }[],
    startPosition: number,
    now: number,
  ) {
    if (sets.length === 0) return;
    await db
      .insert(workoutSets)
      .values(
        sets.map((s, i) => ({
          id: newId(),
          sessionExerciseId,
          position: startPosition + i,
          setType: s.setType,
          targetRepsMin: s.targetRepsMin,
          targetRepsMax: s.targetRepsMax,
          targetWeightKg: s.targetWeightKg,
          ...insertStamp(now),
        })),
      )
      .run();
  }

  const api = {
    async getActive(): Promise<SessionView | null> {
      return ctx.gate.read(async (db) => {
        const id = await findActiveId(db);
        return id ? loadSession(db, id) : null;
      });
    },

    get(sessionId: string): Promise<SessionView | null> {
      return ctx.gate.read((db) => loadSession(db, sessionId));
    },

    /**
     * Starts a workout, empty or from a routine. Only one workout can be open at a time:
     * a second start (double tap, second device action) throws ActiveSessionError.
     */
    async start(options: { templateId?: string | null; name?: string } = {}): Promise<string> {
      const sessionId = newId();
      await ctx.gate.write(async (tx) => {
        const active = await findActiveId(tx);
        if (active) throw new ActiveSessionError(active);
        const now = ctx.now();
        let name = options.name?.trim() || defaultWorkoutName(new Date(now).getHours());
        let templateExercises: (typeof workoutTemplateExercises.$inferSelect)[] = [];
        let templateSets: (typeof workoutTemplateSets.$inferSelect)[] = [];
        if (options.templateId) {
          const t = await tx
            .select()
            .from(workoutTemplates)
            .where(
              and(eq(workoutTemplates.id, options.templateId), live(workoutTemplates.deletedAt)),
            )
            .get();
          if (!t) throw new NotFoundError('Routine', options.templateId);
          name = options.name?.trim() || t.name;
          templateExercises = await tx
            .select()
            .from(workoutTemplateExercises)
            .where(
              and(
                eq(workoutTemplateExercises.templateId, t.id),
                live(workoutTemplateExercises.deletedAt),
              ),
            )
            .orderBy(asc(workoutTemplateExercises.position))
            .all();
          templateSets = templateExercises.length
            ? await tx
                .select()
                .from(workoutTemplateSets)
                .where(
                  and(
                    inArray(
                      workoutTemplateSets.templateExerciseId,
                      templateExercises.map((e) => e.id),
                    ),
                    live(workoutTemplateSets.deletedAt),
                  ),
                )
                .orderBy(asc(workoutTemplateSets.position))
                .all()
            : [];
        }
        await tx
          .insert(workoutSessions)
          .values({
            id: sessionId,
            templateId: options.templateId ?? null,
            name: name.slice(0, 100),
            status: 'active',
            startedAt: now,
            bodyweightKg: await latestBodyweight(tx),
            ...insertStamp(now),
          })
          .run();
        // Superset group ids are re-issued per session.
        const groupMap = new Map<string, string>();
        for (const [position, te] of templateExercises.entries()) {
          let group: string | null = null;
          if (te.supersetGroupId) {
            group = groupMap.get(te.supersetGroupId) ?? newId();
            groupMap.set(te.supersetGroupId, group);
          }
          const seId = newId();
          await tx
            .insert(workoutSessionExercises)
            .values({
              id: seId,
              sessionId,
              exerciseId: te.exerciseId,
              templateExerciseId: te.id,
              position,
              supersetGroupId: group,
              restSeconds: te.restSeconds,
              ...insertStamp(now),
            })
            .run();
          await insertSets(
            tx,
            seId,
            templateSets
              .filter((s) => s.templateExerciseId === te.id)
              .map((s) => ({
                setType: s.setType,
                targetRepsMin: s.targetRepsMin,
                targetRepsMax: s.targetRepsMax,
                targetWeightKg: s.targetWeightKg,
              })),
            0,
            now,
          );
        }
      });
      emit();
      return sessionId;
    },

    /** Appends exercises. Set count mirrors the last time each exercise was done (else 3). */
    async addExercises(sessionId: string, exerciseIds: readonly string[]): Promise<string[]> {
      if (exerciseIds.length === 0) return [];
      const created: string[] = [];
      await ctx.gate.write(async (tx) => {
        await requireOpenSession(tx, sessionId);
        const known = await tx
          .select({ id: exercises.id })
          .from(exercises)
          .where(and(inArray(exercises.id, [...exerciseIds]), live(exercises.deletedAt)))
          .all();
        const knownIds = new Set(known.map((k) => k.id));
        const missing = exerciseIds.filter((id) => !knownIds.has(id));
        if (missing.length) throw new NotFoundError('Exercise', missing[0]!);
        const now = ctx.now();
        const existing = await liveExercisesOf(tx, sessionId);
        const previous = await previousPerformance(tx, exerciseIds, sessionId);
        let position = existing.length;
        for (const exerciseId of exerciseIds) {
          const id = newId();
          created.push(id);
          await tx
            .insert(workoutSessionExercises)
            .values({ id, sessionId, exerciseId, position: position++, ...insertStamp(now) })
            .run();
          const count = Math.min(10, previous.get(exerciseId)?.length || DEFAULT_NEW_SETS);
          await insertSets(
            tx,
            id,
            Array.from({ length: count }, () => ({
              setType: 'working' as const,
              targetRepsMin: null,
              targetRepsMax: null,
              targetWeightKg: null,
            })),
            0,
            now,
          );
        }
      });
      emit();
      return created;
    },

    async removeExercise(sessionExerciseId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const se = await requireSessionExercise(tx, sessionExerciseId);
        const now = ctx.now();
        await tx
          .update(workoutSets)
          .set(deleteStamp(now))
          .where(
            and(eq(workoutSets.sessionExerciseId, sessionExerciseId), live(workoutSets.deletedAt)),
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
        await writeExerciseOrder(tx, await liveExercisesOf(tx, se.sessionId), now);
      });
      emit();
    },

    /** Moves an exercise one place up (-1) or down (+1). */
    async moveExercise(sessionExerciseId: string, direction: -1 | 1): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const se = await requireSessionExercise(tx, sessionExerciseId);
        const list = await liveExercisesOf(tx, se.sessionId);
        const index = list.findIndex((e) => e.id === sessionExerciseId);
        const target = index + direction;
        if (index < 0 || target < 0 || target >= list.length) return;
        const reordered = [...list];
        [reordered[index], reordered[target]] = [reordered[target]!, reordered[index]!];
        await writeExerciseOrder(tx, reordered, ctx.now());
      });
      emit();
    },

    /** Links an exercise with the NEXT one into a superset (joins an existing group). */
    async linkWithNext(sessionExerciseId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const se = await requireSessionExercise(tx, sessionExerciseId);
        const list = await liveExercisesOf(tx, se.sessionId);
        const index = list.findIndex((e) => e.id === sessionExerciseId);
        const next = list[index + 1];
        if (!next) throw new ValidationError('There is no next exercise to superset with');
        const current = list[index]!;
        const group = current.supersetGroupId ?? next.supersetGroupId ?? newId();
        // Merge next's whole group (if any) into this one so the run stays contiguous.
        const oldNextGroup = next.supersetGroupId;
        const updated = list.map((e) =>
          e.id === current.id ||
          e.id === next.id ||
          (oldNextGroup !== null && e.supersetGroupId === oldNextGroup)
            ? { ...e, supersetGroupId: group }
            : e,
        );
        const now = ctx.now();
        for (const e of updated) {
          const before = list.find((l) => l.id === e.id)!;
          if (before.supersetGroupId !== e.supersetGroupId) {
            await tx
              .update(workoutSessionExercises)
              .set({ supersetGroupId: e.supersetGroupId, ...updateStamp(now) })
              .where(eq(workoutSessionExercises.id, e.id))
              .run();
          }
        }
        await writeExerciseOrder(tx, await liveExercisesOf(tx, se.sessionId), now);
      });
      emit();
    },

    /** Removes an exercise from its superset. */
    async unlink(sessionExerciseId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const se = await requireSessionExercise(tx, sessionExerciseId);
        const now = ctx.now();
        await tx
          .update(workoutSessionExercises)
          .set({ supersetGroupId: null, ...updateStamp(now) })
          .where(eq(workoutSessionExercises.id, sessionExerciseId))
          .run();
        await writeExerciseOrder(tx, await liveExercisesOf(tx, se.sessionId), now);
      });
      emit();
    },

    async setSkipped(sessionExerciseId: string, skipped: boolean): Promise<void> {
      await ctx.gate.write(async (tx) => {
        await requireSessionExercise(tx, sessionExerciseId);
        await tx
          .update(workoutSessionExercises)
          .set({ skipped, ...updateStamp(ctx.now()) })
          .where(eq(workoutSessionExercises.id, sessionExerciseId))
          .run();
      });
      emit();
    },

    async setRestSeconds(sessionExerciseId: string, restSeconds: number | null): Promise<void> {
      if (
        restSeconds !== null &&
        (!Number.isInteger(restSeconds) || restSeconds < 0 || restSeconds > 3600)
      ) {
        throw new ValidationError('Rest must be between 0 and 60 minutes');
      }
      await ctx.gate.write(async (tx) => {
        await requireSessionExercise(tx, sessionExerciseId);
        await tx
          .update(workoutSessionExercises)
          .set({ restSeconds, ...updateStamp(ctx.now()) })
          .where(eq(workoutSessionExercises.id, sessionExerciseId))
          .run();
      });
      emit();
    },

    async addSet(sessionExerciseId: string): Promise<string> {
      const id = newId();
      await ctx.gate.write(async (tx) => {
        await requireSessionExercise(tx, sessionExerciseId);
        const last = await tx
          .select()
          .from(workoutSets)
          .where(
            and(eq(workoutSets.sessionExerciseId, sessionExerciseId), live(workoutSets.deletedAt)),
          )
          .orderBy(desc(workoutSets.position))
          .limit(1)
          .get();
        const now = ctx.now();
        await tx
          .insert(workoutSets)
          .values({
            id,
            sessionExerciseId,
            position: (last?.position ?? -1) + 1,
            setType: last?.setType === 'warmup' ? 'working' : (last?.setType ?? 'working'),
            targetRepsMin: last?.targetRepsMin ?? null,
            targetRepsMax: last?.targetRepsMax ?? null,
            targetWeightKg: last?.targetWeightKg ?? null,
            ...insertStamp(now),
          })
          .run();
        await tx
          .update(workoutSessionExercises)
          .set({ completedAt: null, ...updateStamp(now) })
          .where(eq(workoutSessionExercises.id, sessionExerciseId))
          .run();
      });
      emit();
      return id;
    },

    async removeSet(setId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const { set } = await requireSet(tx, setId);
        const now = ctx.now();
        await tx.update(workoutSets).set(deleteStamp(now)).where(eq(workoutSets.id, setId)).run();
        await renumberSets(tx, set.sessionExerciseId, now);
      });
      emit();
    },

    /** Edits weight / reps / RIR / RPE / type of a set (completed or not). */
    async updateSet(setId: string, patch: SetPatch): Promise<void> {
      const parsed = setPatchSchema.safeParse(patch);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const data = parsed.data;
      if (Object.keys(data).length === 0) return;
      await ctx.gate.write(async (tx) => {
        const { set, parent } = await requireSet(tx, setId);
        if (set.isCompleted) {
          const need = requiredValues(parent.loadType);
          const next = { ...set, ...data };
          if (
            (need.reps && (next.reps === null || next.reps < 1)) ||
            (need.weight && next.weightKg === null)
          ) {
            throw new ValidationError('A completed set needs its weight and reps');
          }
        }
        await tx
          .update(workoutSets)
          .set({ ...data, ...updateStamp(ctx.now()) })
          .where(eq(workoutSets.id, setId))
          .run();
      });
      emit();
    },

    /**
     * Marks a set complete. IDEMPOTENT: completing an already-completed set changes nothing,
     * so double taps or retried requests can never duplicate or re-time a set.
     * Empty values are filled from `fill` (the greyed-out previous/target values).
     * Logging a set while the workout is paused resumes it.
     */
    async completeSet(
      setId: string,
      fill: {
        weightKg?: number | null;
        reps?: number | null;
        durationSeconds?: number | null;
      } = {},
    ): Promise<{ alreadyCompleted: boolean }> {
      const result = await ctx.gate.write(async (tx) => {
        const { set, parent } = await requireSet(tx, setId);
        if (set.isCompleted) return { alreadyCompleted: true };
        const weightKg = set.weightKg ?? fill.weightKg ?? null;
        const reps = set.reps ?? fill.reps ?? null;
        const durationSeconds = set.durationSeconds ?? fill.durationSeconds ?? null;
        const need = requiredValues(parent.loadType);
        if (need.weight && weightKg === null) {
          throw new ValidationError('Enter the weight first', { weightKg: 'Required' });
        }
        if (need.reps && (reps === null || reps < 1)) {
          throw new ValidationError('Enter the reps first', { reps: 'Required' });
        }
        if (need.duration && (durationSeconds === null || durationSeconds < 1)) {
          throw new ValidationError('Enter the duration first', { durationSeconds: 'Required' });
        }
        const check = setPatchSchema.safeParse({ weightKg, reps, durationSeconds });
        if (!check.success) throw fromZodIssues(check.error.issues);

        const now = ctx.now();
        await ensureRunning(tx, parent.session, now);
        await tx
          .update(workoutSets)
          .set({
            weightKg,
            reps,
            durationSeconds,
            isCompleted: true,
            completedAt: now,
            ...updateStamp(now),
          })
          .where(eq(workoutSets.id, setId))
          .run();
        const remaining = await tx
          .select({ n: sql<number>`count(*)` })
          .from(workoutSets)
          .where(
            and(
              eq(workoutSets.sessionExerciseId, set.sessionExerciseId),
              live(workoutSets.deletedAt),
              eq(workoutSets.isCompleted, false),
            ),
          )
          .get();
        await tx
          .update(workoutSessionExercises)
          .set({
            startedAt: sql`coalesce(${workoutSessionExercises.startedAt}, ${now})`,
            completedAt: (remaining?.n ?? 0) === 0 ? now : null,
            ...updateStamp(now),
          })
          .where(eq(workoutSessionExercises.id, set.sessionExerciseId))
          .run();
        return { alreadyCompleted: false };
      });
      if (!result.alreadyCompleted) emit();
      return result;
    },

    /** Undo an accidental completion. Idempotent. */
    async uncompleteSet(setId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const { set } = await requireSet(tx, setId);
        if (!set.isCompleted) return;
        const now = ctx.now();
        await tx
          .update(workoutSets)
          .set({ isCompleted: false, completedAt: null, ...updateStamp(now) })
          .where(eq(workoutSets.id, setId))
          .run();
        await tx
          .update(workoutSessionExercises)
          .set({ completedAt: null, ...updateStamp(now) })
          .where(eq(workoutSessionExercises.id, set.sessionExerciseId))
          .run();
      });
      emit();
    },

    async addNote(
      sessionId: string,
      sessionExerciseId: string | null,
      input: NoteInput,
    ): Promise<string> {
      const parsed = noteInputSchema.safeParse(input);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const id = newId();
      await ctx.gate.write(async (tx) => {
        const s = await tx
          .select({ id: workoutSessions.id })
          .from(workoutSessions)
          .where(and(eq(workoutSessions.id, sessionId), live(workoutSessions.deletedAt)))
          .get();
        if (!s) throw new NotFoundError('Workout', sessionId);
        if (sessionExerciseId) {
          const se = await tx
            .select({ sessionId: workoutSessionExercises.sessionId })
            .from(workoutSessionExercises)
            .where(
              and(
                eq(workoutSessionExercises.id, sessionExerciseId),
                live(workoutSessionExercises.deletedAt),
              ),
            )
            .get();
          if (!se || se.sessionId !== sessionId)
            throw new NotFoundError('Exercise in workout', sessionExerciseId);
        }
        await tx
          .insert(workoutNotes)
          .values({ id, sessionId, sessionExerciseId, ...parsed.data, ...insertStamp(ctx.now()) })
          .run();
      });
      ctx.bus.emit(['workout_notes']);
      return id;
    },

    async updateNote(noteId: string, input: NoteInput): Promise<void> {
      const parsed = noteInputSchema.safeParse(input);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      await ctx.gate.write(async (tx) => {
        const n = await tx
          .select({ id: workoutNotes.id })
          .from(workoutNotes)
          .where(and(eq(workoutNotes.id, noteId), live(workoutNotes.deletedAt)))
          .get();
        if (!n) throw new NotFoundError('Note', noteId);
        await tx
          .update(workoutNotes)
          .set({ ...parsed.data, ...updateStamp(ctx.now()) })
          .where(eq(workoutNotes.id, noteId))
          .run();
      });
      ctx.bus.emit(['workout_notes']);
    },

    async deleteNote(noteId: string): Promise<void> {
      await ctx.gate.write((tx) =>
        tx
          .update(workoutNotes)
          .set(deleteStamp(ctx.now()))
          .where(and(eq(workoutNotes.id, noteId), live(workoutNotes.deletedAt)))
          .run(),
      );
      ctx.bus.emit(['workout_notes']);
    },

    async rename(sessionId: string, name: string): Promise<void> {
      const trimmed = name.trim();
      if (!trimmed || trimmed.length > 100)
        throw new ValidationError('Name must be 1–100 characters');
      await ctx.gate.write(async (tx) => {
        const s = await tx
          .select({ id: workoutSessions.id })
          .from(workoutSessions)
          .where(and(eq(workoutSessions.id, sessionId), live(workoutSessions.deletedAt)))
          .get();
        if (!s) throw new NotFoundError('Workout', sessionId);
        await tx
          .update(workoutSessions)
          .set({ name: trimmed, ...updateStamp(ctx.now()) })
          .where(eq(workoutSessions.id, sessionId))
          .run();
      });
      emit();
    },

    async pause(sessionId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const s = await requireOpenSession(tx, sessionId);
        if (s.status === 'paused') return;
        const now = ctx.now();
        await tx
          .update(workoutSessions)
          .set({ status: 'paused', pausedAt: now, ...updateStamp(now) })
          .where(eq(workoutSessions.id, sessionId))
          .run();
      });
      emit();
    },

    async resume(sessionId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const s = await requireOpenSession(tx, sessionId);
        await ensureRunning(tx, s, ctx.now());
      });
      emit();
    },

    /**
     * Finishes the workout. Unfinished sets are discarded, exercises with no completed sets
     * are removed (skipped exercises are kept as a record), totals are computed and cached.
     * Requires at least one completed set; an empty workout should be cancelled instead.
     */
    async finish(sessionId: string): Promise<SessionSummary> {
      await ctx.gate.write(async (tx) => {
        const s = await requireOpenSession(tx, sessionId);
        const now = ctx.now();
        const view = (await loadSession(tx, sessionId))!;
        const completedCount = view.exercises.reduce(
          (n, e) => n + e.sets.filter((x) => x.isCompleted).length,
          0,
        );
        if (completedCount === 0) {
          throw new ValidationError('Complete at least one set, or cancel the workout instead');
        }
        const incomplete = view.exercises.flatMap((e) =>
          e.sets.filter((x) => !x.isCompleted).map((x) => x.id),
        );
        if (incomplete.length) {
          await tx
            .update(workoutSets)
            .set(deleteStamp(now))
            .where(inArray(workoutSets.id, incomplete))
            .run();
        }
        for (const e of view.exercises) {
          const done = e.sets.filter((x) => x.isCompleted);
          if (done.length === 0 && !e.skipped) {
            await tx
              .update(workoutNotes)
              .set(deleteStamp(now))
              .where(and(eq(workoutNotes.sessionExerciseId, e.id), live(workoutNotes.deletedAt)))
              .run();
            await tx
              .update(workoutSessionExercises)
              .set(deleteStamp(now))
              .where(eq(workoutSessionExercises.id, e.id))
              .run();
          } else {
            if (done.length !== e.sets.length) await renumberSets(tx, e.id, now);
            if (done.length && e.completedAt === null) {
              const last = Math.max(...done.map((x) => x.completedAt ?? now));
              await tx
                .update(workoutSessionExercises)
                .set({ completedAt: last, ...updateStamp(now) })
                .where(eq(workoutSessionExercises.id, e.id))
                .run();
            }
          }
        }
        await writeExerciseOrder(tx, await liveExercisesOf(tx, sessionId), now);
        const finalView = (await loadSession(tx, sessionId))!;
        const { total } = computeTotals(finalView);
        const pause =
          s.status === 'paused'
            ? resumePatch(s, now)
            : { pausedAt: null, totalPausedMs: s.totalPausedMs };
        await tx
          .update(workoutSessions)
          .set({
            status: 'completed',
            endedAt: now,
            ...pause,
            totalVolumeKg: total.volumeKg,
            totalSets: total.sets,
            totalReps: total.reps,
            ...updateStamp(now),
          })
          .where(eq(workoutSessions.id, sessionId))
          .run();
      });
      emit();
      const summary = await api.summary(sessionId);
      if (!summary) throw new NotFoundError('Workout', sessionId);
      return summary;
    },

    /** Discards an open workout entirely. */
    async cancel(sessionId: string): Promise<void> {
      await ctx.gate.write(async (tx) => {
        await requireOpenSession(tx, sessionId);
        const now = ctx.now();
        const exIds = (await liveExercisesOf(tx, sessionId)).map((e) => e.id);
        if (exIds.length) {
          await tx
            .update(workoutSets)
            .set(deleteStamp(now))
            .where(and(inArray(workoutSets.sessionExerciseId, exIds), live(workoutSets.deletedAt)))
            .run();
          await tx
            .update(workoutSessionExercises)
            .set(deleteStamp(now))
            .where(inArray(workoutSessionExercises.id, exIds))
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
      });
      emit();
    },

    async summary(sessionId: string): Promise<SessionSummary | null> {
      const view = await api.get(sessionId);
      if (!view) return null;
      const { per, total } = computeTotals(view);
      return {
        ...view,
        durationMs: elapsedMs(view, ctx.now()),
        totals: total,
        exerciseTotals: per,
      };
    },

    recent(limit = 10): Promise<SessionListItem[]> {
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
            exerciseCount: sql<number>`(select count(*) from workout_session_exercises se where se.session_id = "workout_sessions"."id" and se.deleted_at is null)`,
          })
          .from(workoutSessions)
          .where(and(eq(workoutSessions.status, 'completed'), live(workoutSessions.deletedAt)))
          .orderBy(desc(workoutSessions.startedAt))
          .limit(limit)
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
          exerciseCount: Number(r.exerciseCount),
        }));
      });
    },
  };
  return api;
}

export type SessionRepository = ReturnType<typeof createSessionRepository>;
