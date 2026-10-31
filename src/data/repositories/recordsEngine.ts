/**
 * Persists personal records and badges derived from workout history.
 *
 * Records are DERIVED data: after any change to history (finishing, editing or deleting a
 * workout, changing the e1RM formula) the affected exercises are replayed with the pure PR
 * engine and the table is brought in line: new events inserted, changed ones updated, stale
 * ones soft-deleted. Ids are deterministic (session-exercise + record type), so two devices
 * computing the same history produce identical rows and sync never duplicates them.
 */
import { and, asc, eq, inArray, sql } from 'drizzle-orm';

import type { E1rmFormula, LoadType } from '@/core/domain/enums';
import { CLUB_LIFTS, computeBadges } from '@/core/records/badges';
import { detectRecords, type Performance, type RecordEvent } from '@/core/records/records';
import {
  exercises,
  personalRecords,
  profile,
  userAchievements,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
} from '@/db/schema';
import { PROFILE_ID } from '@/db/seed/builtins';
import type { Queryable } from '@/db/types';
import { builtinIds } from '@/lib/deterministicIds';
import { deleteStamp, insertStamp, updateStamp } from './context';
import { live } from './shared';

export async function readFormula(
  db: Queryable,
): Promise<{ formula: E1rmFormula; weekStartsOn: 0 | 1 | 6 }> {
  const row = await db
    .select({ formula: profile.e1rmFormula, weekStartsOn: profile.weekStartsOn })
    .from(profile)
    .where(eq(profile.id, PROFILE_ID))
    .get();
  const w = row?.weekStartsOn;
  return { formula: row?.formula ?? 'epley', weekStartsOn: w === 0 || w === 6 ? w : 1 };
}

/** Completed-workout history of one exercise as engine input. */
export async function loadPerformances(
  db: Queryable,
  exerciseId: string,
): Promise<{ loadType: LoadType | null; performances: Performance[] }> {
  const ex = await db
    .select({ loadType: exercises.loadType })
    .from(exercises)
    .where(eq(exercises.id, exerciseId))
    .get();
  const rows = await db
    .select({
      sessionId: workoutSessions.id,
      sessionExerciseId: workoutSessionExercises.id,
      performedAt: workoutSessions.startedAt,
      bodyweightKg: workoutSessions.bodyweightKg,
      setId: workoutSets.id,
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
      ),
    )
    .orderBy(asc(workoutSessions.startedAt), asc(workoutSets.position))
    .all();
  const map = new Map<string, Performance & { sets: Performance['sets'][number][] }>();
  for (const r of rows) {
    let p = map.get(r.sessionExerciseId);
    if (!p) {
      p = {
        sessionId: r.sessionId,
        sessionExerciseId: r.sessionExerciseId,
        performedAt: r.performedAt,
        bodyweightKg: r.bodyweightKg,
        sets: [],
      };
      map.set(r.sessionExerciseId, p);
    }
    p.sets.push({
      id: r.setId,
      setType: r.setType,
      weightKg: r.weightKg,
      reps: r.reps,
      isCompleted: r.isCompleted,
    });
  }
  return { loadType: ex?.loadType ?? null, performances: [...map.values()] };
}

/** Replays one exercise and syncs its personal_records rows. Returns the current events. */
export async function recomputeExerciseRecords(
  db: Queryable,
  exerciseId: string,
  formula: E1rmFormula,
  now: number,
): Promise<RecordEvent[]> {
  const { loadType, performances } = await loadPerformances(db, exerciseId);
  const events = loadType ? detectRecords(performances, loadType, formula) : [];
  const existing = await db
    .select()
    .from(personalRecords)
    .where(eq(personalRecords.exerciseId, exerciseId))
    .all();
  const byId = new Map(existing.map((r) => [r.id, r]));
  const keep = new Set<string>();

  for (const e of events) {
    const id = builtinIds.record(e.sessionExerciseId, e.recordType);
    keep.add(id);
    const values = {
      exerciseId,
      sessionId: e.sessionId,
      sessionExerciseId: e.sessionExerciseId,
      setId: e.setId,
      recordType: e.recordType,
      value: e.value,
      weightKg: e.weightKg,
      reps: e.reps,
      previousValue: e.previousValue,
      achievedAt: e.achievedAt,
    };
    const old = byId.get(id);
    if (!old) {
      await db
        .insert(personalRecords)
        .values({ id, ...values, ...insertStamp(now) })
        .run();
    } else {
      const changed =
        old.deletedAt !== null ||
        old.value !== values.value ||
        old.previousValue !== values.previousValue ||
        old.setId !== values.setId ||
        old.weightKg !== values.weightKg ||
        old.reps !== values.reps ||
        old.achievedAt !== values.achievedAt;
      if (changed) {
        await db
          .update(personalRecords)
          .set({ ...values, deletedAt: null, ...updateStamp(now) })
          .where(eq(personalRecords.id, id))
          .run();
      }
    }
  }
  const stale = existing.filter((r) => r.deletedAt === null && !keep.has(r.id)).map((r) => r.id);
  if (stale.length) {
    await db
      .update(personalRecords)
      .set(deleteStamp(now))
      .where(inArray(personalRecords.id, stale))
      .run();
  }
  return events;
}

/** Recomputes every badge from history and syncs user_achievements. */
export async function recomputeBadges(db: Queryable, weekStartsOn: 0 | 1 | 6, now: number) {
  const sessions = await db
    .select({
      id: workoutSessions.id,
      startedAt: workoutSessions.startedAt,
      totalVolumeKg: workoutSessions.totalVolumeKg,
    })
    .from(workoutSessions)
    .where(and(eq(workoutSessions.status, 'completed'), live(workoutSessions.deletedAt)))
    .all();
  const records = await db
    .select({ sessionId: personalRecords.sessionId, achievedAt: personalRecords.achievedAt })
    .from(personalRecords)
    .where(live(personalRecords.deletedAt))
    .all();
  const liftMaxima = await db
    .select({
      exerciseId: workoutSessionExercises.exerciseId,
      sessionId: workoutSessions.id,
      performedAt: workoutSessions.startedAt,
      maxWeightKg: sql<number>`max(${workoutSets.weightKg})`,
    })
    .from(workoutSets)
    .innerJoin(
      workoutSessionExercises,
      eq(workoutSessionExercises.id, workoutSets.sessionExerciseId),
    )
    .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
    .where(
      and(
        inArray(
          workoutSessionExercises.exerciseId,
          CLUB_LIFTS.map((c) => c.exerciseId),
        ),
        eq(workoutSessions.status, 'completed'),
        live(workoutSessions.deletedAt),
        live(workoutSessionExercises.deletedAt),
        live(workoutSets.deletedAt),
        eq(workoutSets.isCompleted, true),
        sql`${workoutSets.setType} <> 'warmup'`,
        sql`${workoutSets.reps} >= 1`,
      ),
    )
    .groupBy(workoutSessions.id, workoutSessionExercises.exerciseId)
    .all();

  const earned = computeBadges({ sessions, records, liftMaxima, weekStartsOn });
  const existing = await db.select().from(userAchievements).all();
  const byKey = new Map(existing.map((a) => [a.badgeKey, a]));
  const keep = new Set<string>();
  for (const b of earned) {
    keep.add(b.key);
    const old = byKey.get(b.key);
    if (!old) {
      await db
        .insert(userAchievements)
        .values({
          id: builtinIds.achievement(b.key),
          badgeKey: b.key,
          achievedAt: b.achievedAt,
          sourceId: b.sourceId,
          ...insertStamp(now),
        })
        .run();
    } else if (
      old.deletedAt !== null ||
      old.achievedAt !== b.achievedAt ||
      old.sourceId !== b.sourceId
    ) {
      await db
        .update(userAchievements)
        .set({
          achievedAt: b.achievedAt,
          sourceId: b.sourceId,
          deletedAt: null,
          ...updateStamp(now),
        })
        .where(eq(userAchievements.id, old.id))
        .run();
    }
  }
  const stale = existing
    .filter((a) => a.deletedAt === null && !keep.has(a.badgeKey))
    .map((a) => a.id);
  if (stale.length) {
    await db
      .update(userAchievements)
      .set(deleteStamp(now))
      .where(inArray(userAchievements.id, stale))
      .run();
  }
}

/** Recompute records for exercises + all badges. Call inside the write that changed history. */
export async function refreshDerived(db: Queryable, exerciseIds: Iterable<string>, now: number) {
  const { formula, weekStartsOn } = await readFormula(db);
  for (const id of new Set(exerciseIds)) await recomputeExerciseRecords(db, id, formula, now);
  await recomputeBadges(db, weekStartsOn, now);
}
