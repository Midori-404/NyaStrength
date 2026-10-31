import { and, desc, eq, sql } from 'drizzle-orm';

import {
  exercises,
  personalRecords,
  userAchievements,
  workoutSessionExercises,
  workoutSessions,
} from '@/db/schema';
import type { RepositoryContext } from './context';
import { readFormula, recomputeBadges, recomputeExerciseRecords } from './recordsEngine';
import type { RecordView } from './sessionRepository';
import { live } from './shared';

const columns = {
  id: personalRecords.id,
  exerciseId: personalRecords.exerciseId,
  exerciseName: exercises.name,
  loadType: exercises.loadType,
  recordType: personalRecords.recordType,
  value: personalRecords.value,
  weightKg: personalRecords.weightKg,
  reps: personalRecords.reps,
  previousValue: personalRecords.previousValue,
  achievedAt: personalRecords.achievedAt,
};

export function createRecordsRepository(ctx: RepositoryContext) {
  return {
    recent(limit = 20): Promise<RecordView[]> {
      return ctx.gate.read((db) =>
        db
          .select(columns)
          .from(personalRecords)
          .innerJoin(exercises, eq(exercises.id, personalRecords.exerciseId))
          .where(live(personalRecords.deletedAt))
          .orderBy(desc(personalRecords.achievedAt), desc(personalRecords.value))
          .limit(limit)
          .all(),
      );
    },

    forExercise(exerciseId: string): Promise<RecordView[]> {
      return ctx.gate.read((db) =>
        db
          .select(columns)
          .from(personalRecords)
          .innerJoin(exercises, eq(exercises.id, personalRecords.exerciseId))
          .where(and(eq(personalRecords.exerciseId, exerciseId), live(personalRecords.deletedAt)))
          .orderBy(desc(personalRecords.achievedAt))
          .all(),
      );
    },

    badges(): Promise<{ key: string; achievedAt: number; sourceId: string | null }[]> {
      return ctx.gate.read((db) =>
        db
          .select({
            key: userAchievements.badgeKey,
            achievedAt: userAchievements.achievedAt,
            sourceId: userAchievements.sourceId,
          })
          .from(userAchievements)
          .where(live(userAchievements.deletedAt))
          .orderBy(desc(userAchievements.achievedAt))
          .all(),
      );
    },

    /** Rebuilds every record and badge from history (e.g. after changing the e1RM formula). */
    async rebuildAll(): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        const { formula, weekStartsOn } = await readFormula(tx);
        const ids = await tx
          .selectDistinct({ id: workoutSessionExercises.exerciseId })
          .from(workoutSessionExercises)
          .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
          .where(sql`${workoutSessions.status} = 'completed'`)
          .all();
        const withRecords = await tx
          .selectDistinct({ id: personalRecords.exerciseId })
          .from(personalRecords)
          .all();
        for (const id of new Set([...ids, ...withRecords].map((r) => r.id))) {
          await recomputeExerciseRecords(tx, id, formula, now);
        }
        await recomputeBadges(tx, weekStartsOn, now);
      });
      ctx.bus.emit(['personal_records', 'user_achievements']);
    },
  };
}

export type RecordsRepository = ReturnType<typeof createRecordsRepository>;
