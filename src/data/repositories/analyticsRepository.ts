/**
 * Read-only analytics over completed workouts. Aggregation of per-set data happens in pure
 * code (core/volume, core/e1rm) so charts and statistics use exactly the same rules as the
 * rest of the app.
 */
import { and, asc, desc, eq, gte, lte, ne, sql } from 'drizzle-orm';

import type { DateRange } from '@/core/analytics/analytics';
import type { MuscleGroup } from '@/core/domain/enums';
import { estimate1rm } from '@/core/e1rm/e1rm';
import { elapsedMs } from '@/core/session/session';
import { countsTowardTotals, exerciseTotals } from '@/core/volume/volume';
import { exercises, workoutSessionExercises, workoutSessions, workoutSets } from '@/db/schema';
import type { Queryable } from '@/db/types';
import type { RepositoryContext } from './context';
import { readFormula } from './recordsEngine';
import { live } from './shared';

export type SessionPoint = {
  id: string;
  startedAt: number;
  durationMs: number;
  volumeKg: number;
  sets: number;
  reps: number;
};

/** Completed working sets (no warm-ups) per primary muscle in a range. */
export type MuscleSets = { muscle: MuscleGroup; sets: number };

export type ExercisePoint = {
  sessionId: string;
  performedAt: number;
  /** Heaviest completed working set (with ≥1 rep). */
  topWeightKg: number | null;
  topWeightReps: number | null;
  /** Best estimated 1RM of the workout (sets ≤ 12 reps). */
  bestE1rm: number | null;
  /** Most reps in a single set. */
  maxReps: number;
  volumeKg: number;
  reps: number;
  sets: number;
};

export type ExerciseStats = {
  timesPerformed: number;
  firstPerformedAt: number | null;
  lastPerformedAt: number | null;
  bestWeight: { weightKg: number; reps: number; at: number } | null;
  bestReps: { reps: number; weightKg: number | null; at: number } | null;
  bestE1rm: { value: number; weightKg: number; reps: number; at: number } | null;
  totalVolumeKg: number;
  totalReps: number;
  totalSets: number;
};

async function exercisePoints(
  db: Queryable,
  exerciseId: string,
  range: DateRange | null,
): Promise<ExercisePoint[]> {
  const ex = await db
    .select({ loadType: exercises.loadType })
    .from(exercises)
    .where(eq(exercises.id, exerciseId))
    .get();
  if (!ex) return [];
  const { formula } = await readFormula(db);
  const rows = await db
    .select({
      sessionId: workoutSessions.id,
      performedAt: workoutSessions.startedAt,
      bodyweightKg: workoutSessions.bodyweightKg,
      setType: workoutSets.setType,
      weightKg: workoutSets.weightKg,
      reps: workoutSets.reps,
      isCompleted: workoutSets.isCompleted,
    })
    .from(workoutSets)
    .innerJoin(
      workoutSessionExercises,
      eq(workoutSessionExercises.id, workoutSets.sessionExerciseId),
    )
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
    .where(
      and(
        eq(workoutSessionExercises.exerciseId, exerciseId),
        eq(workoutSessions.status, 'completed'),
        live(workoutSessions.deletedAt),
        live(workoutSessionExercises.deletedAt),
        live(workoutSets.deletedAt),
        eq(workoutSets.isCompleted, true),
        range ? gte(workoutSessions.startedAt, range.from) : undefined,
        range ? lte(workoutSessions.startedAt, range.to) : undefined,
      ),
    )
    .orderBy(asc(workoutSessions.startedAt), asc(workoutSets.position))
    .all();

  const bySession = new Map<
    string,
    { performedAt: number; bodyweightKg: number | null; sets: typeof rows }
  >();
  for (const r of rows) {
    const g = bySession.get(r.sessionId) ?? {
      performedAt: r.performedAt,
      bodyweightKg: r.bodyweightKg,
      sets: [],
    };
    g.sets.push(r);
    bySession.set(r.sessionId, g);
  }
  const usesWeight = ex.loadType === 'weight_reps' || ex.loadType === 'weighted_bodyweight';
  const points: ExercisePoint[] = [];
  for (const [sessionId, g] of bySession) {
    const working = g.sets.filter((s) => countsTowardTotals(s) && (s.reps ?? 0) >= 1);
    if (working.length === 0) continue;
    let top: (typeof working)[number] | null = null;
    let best: number | null = null;
    for (const s of working) {
      if (usesWeight && (top === null || (s.weightKg ?? 0) > (top.weightKg ?? 0))) top = s;
      const e = usesWeight ? estimate1rm(s.weightKg, s.reps, formula) : null;
      if (e !== null && (best === null || e > best)) best = e;
    }
    const totals = exerciseTotals(g.sets, ex.loadType, g.bodyweightKg);
    points.push({
      sessionId,
      performedAt: g.performedAt,
      topWeightKg: top?.weightKg ?? null,
      topWeightReps: top?.reps ?? null,
      bestE1rm: best,
      maxReps: Math.max(...working.map((s) => s.reps ?? 0)),
      volumeKg: totals.volumeKg,
      reps: totals.reps,
      sets: totals.sets,
    });
  }
  return points;
}

export function createAnalyticsRepository(ctx: RepositoryContext) {
  return {
    /** One point per completed workout in the range (oldest first). */
    sessions(range: DateRange): Promise<SessionPoint[]> {
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select({
            id: workoutSessions.id,
            startedAt: workoutSessions.startedAt,
            endedAt: workoutSessions.endedAt,
            pausedAt: workoutSessions.pausedAt,
            totalPausedMs: workoutSessions.totalPausedMs,
            volumeKg: workoutSessions.totalVolumeKg,
            sets: workoutSessions.totalSets,
            reps: workoutSessions.totalReps,
          })
          .from(workoutSessions)
          .where(
            and(
              eq(workoutSessions.status, 'completed'),
              live(workoutSessions.deletedAt),
              gte(workoutSessions.startedAt, range.from),
              lte(workoutSessions.startedAt, range.to),
            ),
          )
          .orderBy(asc(workoutSessions.startedAt))
          .all();
        return rows.map((r) => ({
          id: r.id,
          startedAt: r.startedAt,
          durationMs: elapsedMs(r, r.endedAt ?? r.startedAt),
          volumeKg: r.volumeKg,
          sets: r.sets,
          reps: r.reps,
        }));
      });
    },

    /** Working sets per primary muscle (most first), counted by the same rule as totals. */
    muscleSets(range: DateRange): Promise<MuscleSets[]> {
      return ctx.gate.read(async (db) => {
        const sets = sql<number>`count(*)`;
        const rows = await db
          .select({ muscle: exercises.primaryMuscle, sets })
          .from(workoutSets)
          .innerJoin(
            workoutSessionExercises,
            eq(workoutSessionExercises.id, workoutSets.sessionExerciseId),
          )
          .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
          .innerJoin(exercises, eq(exercises.id, workoutSessionExercises.exerciseId))
          .where(
            and(
              eq(workoutSessions.status, 'completed'),
              live(workoutSessions.deletedAt),
              live(workoutSessionExercises.deletedAt),
              live(workoutSets.deletedAt),
              eq(workoutSets.isCompleted, true),
              ne(workoutSets.setType, 'warmup'),
              gte(workoutSessions.startedAt, range.from),
              lte(workoutSessions.startedAt, range.to),
            ),
          )
          .groupBy(exercises.primaryMuscle)
          .orderBy(desc(sets), asc(exercises.primaryMuscle))
          .all();
        return rows.map((r) => ({ muscle: r.muscle, sets: Number(r.sets) }));
      });
    },

    exerciseSeries(exerciseId: string, range: DateRange): Promise<ExercisePoint[]> {
      return ctx.gate.read((db) => exercisePoints(db, exerciseId, range));
    },

    exerciseStats(exerciseId: string): Promise<ExerciseStats> {
      return ctx.gate.read(async (db) => {
        const points = await exercisePoints(db, exerciseId, null);
        const stats: ExerciseStats = {
          timesPerformed: points.length,
          firstPerformedAt: points[0]?.performedAt ?? null,
          lastPerformedAt: points[points.length - 1]?.performedAt ?? null,
          bestWeight: null,
          bestReps: null,
          bestE1rm: null,
          totalVolumeKg: 0,
          totalReps: 0,
          totalSets: 0,
        };
        for (const p of points) {
          stats.totalVolumeKg += p.volumeKg;
          stats.totalReps += p.reps;
          stats.totalSets += p.sets;
          if (
            p.topWeightKg !== null &&
            p.topWeightKg > 0 &&
            (!stats.bestWeight || p.topWeightKg > stats.bestWeight.weightKg)
          ) {
            stats.bestWeight = {
              weightKg: p.topWeightKg,
              reps: p.topWeightReps ?? 0,
              at: p.performedAt,
            };
          }
          if (!stats.bestReps || p.maxReps > stats.bestReps.reps) {
            stats.bestReps = { reps: p.maxReps, weightKg: null, at: p.performedAt };
          }
          if (p.bestE1rm !== null && (!stats.bestE1rm || p.bestE1rm > stats.bestE1rm.value)) {
            stats.bestE1rm = {
              value: p.bestE1rm,
              weightKg: p.topWeightKg ?? 0,
              reps: p.topWeightReps ?? 0,
              at: p.performedAt,
            };
          }
        }
        return stats;
      });
    },
  };
}

export type AnalyticsRepository = ReturnType<typeof createAnalyticsRepository>;
