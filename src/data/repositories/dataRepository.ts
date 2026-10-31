/**
 * Whole-database operations on the user's data: erase (sign-out without keeping data,
 * switching accounts) — and, with export/restore, backups.
 */
import { format } from 'date-fns';
import { and, asc, eq, inArray, isNull, sql } from 'drizzle-orm';
import { z } from 'zod';

import type { UnitSystem } from '@/core/domain/enums';
import { toCsv } from '@/core/export/csv';
import { fromCm, fromKg, lengthUnitFor, roundDecimals } from '@/core/units/units';
import { PROFILE_ID } from '@/db/seed/builtins';
import { ValidationError } from '@/lib/errors';
import { SYNC_TABLES, fromWire, toWire, type WireRow } from '@/sync/tables';
import { refreshDerived } from './recordsEngine';

import {
  appKv,
  bodyMetricTypes,
  bodyMetrics,
  exerciseFavorites,
  exercises,
  personalRecords,
  profile,
  syncMetadata,
  userAchievements,
  workoutNotes,
  workoutPrograms,
  workoutSessionExercises,
  workoutSessions,
  workoutSets,
  workoutTemplateExercises,
  workoutTemplateSets,
  workoutTemplates,
} from '@/db/schema';
import { ensureProfile } from '@/db/seed/seed';
import type { Queryable } from '@/db/types';
import type { TableName } from '../events';
import type { RepositoryContext } from './context';

/** app_kv keys that describe the user's data (not device preferences). */
export const USER_DATA_KV_KEYS = ['sync.owner', 'rest-timer'];

export const USER_DATA_TABLES: TableName[] = [
  'profile',
  'exercises',
  'exercise_favorites',
  'workout_programs',
  'workout_templates',
  'workout_template_exercises',
  'workout_template_sets',
  'workout_sessions',
  'workout_session_exercises',
  'workout_sets',
  'workout_notes',
  'personal_records',
  'user_achievements',
  'body_metric_types',
  'body_metrics',
  'sync_metadata',
  'app_kv',
];

/**
 * Deletes every workout, routine, custom exercise, measurement, record and setting, then
 * recreates the default profile. Built-in exercises and measurement types stay.
 * Children are deleted before parents so foreign keys are never violated.
 */
export async function wipeUserData(tx: Queryable, now: number): Promise<void> {
  await tx.delete(personalRecords).run();
  await tx.delete(userAchievements).run();
  await tx.delete(workoutNotes).run();
  await tx.delete(workoutSets).run();
  await tx.delete(workoutSessionExercises).run();
  await tx.delete(workoutSessions).run();
  await tx.delete(workoutTemplateSets).run();
  await tx.delete(workoutTemplateExercises).run();
  await tx.delete(workoutTemplates).run();
  await tx.delete(workoutPrograms).run();
  await tx.delete(exerciseFavorites).run();
  await tx.delete(bodyMetrics).run();
  await tx.delete(bodyMetricTypes).where(eq(bodyMetricTypes.isBuiltin, false)).run();
  await tx.delete(exercises).where(eq(exercises.isBuiltin, false)).run();
  await tx.delete(profile).run();
  await tx.delete(syncMetadata).run();
  await tx.delete(appKv).where(inArray(appKv.key, USER_DATA_KV_KEYS)).run();
  await ensureProfile(tx, now);
}

// ---------------------------------------------------------------------------------------------
// JSON backup
// ---------------------------------------------------------------------------------------------

export const BACKUP_FORMAT = 'nyastrength-backup';
export const BACKUP_VERSION = 1;

/**
 * A full backup: every synced table in the same row format the cloud uses (snake_case,
 * ISO-8601 times). Deleted rows are kept as deletion markers so a restored device that syncs
 * also deletes them elsewhere. Records and badges are rebuilt after a restore.
 */
export type Backup = {
  format: typeof BACKUP_FORMAT;
  version: number;
  exportedAt: string;
  tables: Record<string, WireRow[]>;
};

const backupSchema = z.object({
  format: z.literal(BACKUP_FORMAT),
  version: z.number().int().min(1),
  exportedAt: z.string(),
  tables: z.record(z.string(), z.array(z.record(z.string(), z.unknown()))),
});

export type RestoreSummary = {
  workouts: number;
  sets: number;
  routines: number;
  customExercises: number;
  measurements: number;
};

/** Parses and checks a backup file's text. Throws ValidationError with a readable reason. */
export function parseBackup(text: string): Backup {
  let json: unknown;
  try {
    json = JSON.parse(text.replace(/^\uFEFF/, ''));
  } catch {
    throw new ValidationError('This file is not a NyaStrength backup (it is not valid JSON).');
  }
  const format = (json as { format?: unknown } | null)?.format;
  if (format !== BACKUP_FORMAT) {
    throw new ValidationError('This file is not a NyaStrength backup.');
  }
  const parsed = backupSchema.safeParse(json);
  if (!parsed.success) {
    throw new ValidationError('This backup file is damaged or incomplete.');
  }
  if (parsed.data.version > BACKUP_VERSION) {
    throw new ValidationError(
      'This backup was made by a newer version of NyaStrength. Update the app, then try again.',
    );
  }
  return parsed.data as Backup;
}

function summarise(tables: Record<string, WireRow[]>): RestoreSummary {
  const live = (t: string, pred: (r: WireRow) => boolean = () => true) =>
    (tables[t] ?? []).filter((r) => !r.deleted_at && pred(r)).length;
  return {
    workouts: live('workout_sessions', (r) => r.status === 'completed'),
    sets: live('workout_sets', (r) => r.is_completed === true),
    routines: live('workout_templates'),
    customExercises: live('exercises'),
    measurements: live('body_metrics'),
  };
}

// ---------------------------------------------------------------------------------------------

export function createDataRepository(ctx: RepositoryContext) {
  return {
    async wipe(): Promise<void> {
      await ctx.gate.write((tx) => wipeUserData(tx, ctx.now()));
      ctx.bus.emit(USER_DATA_TABLES);
    },

    /** A complete backup of the user's data. */
    exportBackup(): Promise<Backup> {
      return ctx.gate.read(async (db) => {
        const tables: Record<string, WireRow[]> = {};
        for (const spec of SYNC_TABLES) {
          const rows = (await db.select().from(spec.table).where(spec.pushable).all()) as Record<
            string,
            unknown
          >[];
          tables[spec.remote] = rows.map((r) => toWire(spec, r, PROFILE_ID));
        }
        return {
          format: BACKUP_FORMAT,
          version: BACKUP_VERSION,
          exportedAt: new Date(ctx.now()).toISOString(),
          tables,
        };
      });
    },

    /** What a backup contains, for the confirmation dialog. */
    summarise(backup: Backup): RestoreSummary {
      return summarise(backup.tables);
    },

    /**
     * Replaces ALL data on this device with the backup, in one transaction: if anything in
     * the file is invalid, nothing changes. Restored rows are marked for upload, so a
     * signed-in device backs them up (newer changes already in the account still win).
     */
    async restoreBackup(backup: Backup): Promise<RestoreSummary> {
      await ctx.gate.write(async (tx) => {
        await tx.run(sql`PRAGMA defer_foreign_keys = ON`);
        const now = ctx.now();
        await wipeUserData(tx, now);
        try {
          for (const spec of SYNC_TABLES) {
            const rows = backup.tables[spec.remote] ?? [];
            if (rows.length === 0) continue;
            if (spec.local === 'profile') await tx.delete(profile).run();
            const values = rows.map((r) => ({
              ...fromWire(spec, r),
              dirty: true,
              serverRev: null,
            }));
            for (let i = 0; i < values.length; i += 100) {
              await tx
                .insert(spec.table)
                .values(values.slice(i, i + 100) as never)
                .run();
            }
          }
          await ensureProfile(tx, now);
          const used = await tx
            .selectDistinct({ id: workoutSessionExercises.exerciseId })
            .from(workoutSessionExercises)
            .all();
          await refreshDerived(
            tx,
            used.map((u) => u.id),
            now,
          );
          // Foreign keys are checked at commit; check now to give a clear message.
          const broken = await tx.all(sql`PRAGMA foreign_key_check`);
          if ((broken as unknown[]).length > 0) throw new Error('missing linked rows');
        } catch (error) {
          const reason = error instanceof Error ? error.message : String(error);
          throw new ValidationError(`This backup file is damaged or incomplete (${reason}).`);
        }
      });
      ctx.bus.emit(USER_DATA_TABLES);
      return summarise(backup.tables);
    },

    /** Every completed set of every finished workout, one row per set. */
    workoutsCsv(unit: UnitSystem): Promise<string> {
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select({
            startedAt: workoutSessions.startedAt,
            endedAt: workoutSessions.endedAt,
            totalPausedMs: workoutSessions.totalPausedMs,
            workout: workoutSessions.name,
            exercise: exercises.name,
            exercisePosition: workoutSessionExercises.position,
            setPosition: workoutSets.position,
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
            eq(workoutSessionExercises.id, workoutSets.sessionExerciseId),
          )
          .innerJoin(workoutSessions, eq(workoutSessions.id, workoutSessionExercises.sessionId))
          .innerJoin(exercises, eq(exercises.id, workoutSessionExercises.exerciseId))
          .where(
            and(
              eq(workoutSessions.status, 'completed'),
              isNull(workoutSessions.deletedAt),
              isNull(workoutSessionExercises.deletedAt),
              isNull(workoutSets.deletedAt),
              eq(workoutSets.isCompleted, true),
            ),
          )
          .orderBy(
            asc(workoutSessions.startedAt),
            asc(workoutSessionExercises.position),
            asc(workoutSets.position),
          )
          .all();
        const setNumber = new Map<string, number>();
        return toCsv(
          [
            'Date',
            'Time',
            'Workout',
            'Workout duration (min)',
            'Exercise',
            'Set',
            'Set type',
            `Weight (${unit})`,
            'Reps',
            'Duration (s)',
            'RIR',
            'RPE',
          ],
          rows.map((r) => {
            const key = `${r.startedAt}:${r.exercisePosition}`;
            const n = (setNumber.get(key) ?? 0) + 1;
            setNumber.set(key, n);
            const minutes = r.endedAt
              ? Math.round((r.endedAt - r.startedAt - r.totalPausedMs) / 60000)
              : null;
            return [
              format(r.startedAt, 'yyyy-MM-dd'),
              format(r.startedAt, 'HH:mm'),
              r.workout,
              minutes,
              r.exercise,
              n,
              r.setType,
              r.weightKg === null ? null : roundDecimals(fromKg(r.weightKg, unit), 2),
              r.reps,
              r.durationSeconds,
              r.rir,
              r.rpe,
            ];
          }),
        );
      });
    },

    /** Every body measurement, in the user's units. */
    measurementsCsv(unit: UnitSystem): Promise<string> {
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select({
            measuredAt: bodyMetrics.measuredAt,
            name: bodyMetricTypes.name,
            kind: bodyMetricTypes.kind,
            value: bodyMetrics.value,
            note: bodyMetrics.note,
          })
          .from(bodyMetrics)
          .innerJoin(bodyMetricTypes, eq(bodyMetricTypes.id, bodyMetrics.typeId))
          .where(and(isNull(bodyMetrics.deletedAt), isNull(bodyMetricTypes.deletedAt)))
          .orderBy(asc(bodyMetrics.measuredAt))
          .all();
        const length = lengthUnitFor(unit);
        return toCsv(
          ['Date', 'Time', 'Measurement', 'Value', 'Unit', 'Note'],
          rows.map((r) => {
            const [value, u] =
              r.kind === 'mass'
                ? [fromKg(r.value, unit), unit]
                : r.kind === 'length'
                  ? [fromCm(r.value, length), length]
                  : r.kind === 'percent'
                    ? [r.value, '%']
                    : [r.value, ''];
            return [
              format(r.measuredAt, 'yyyy-MM-dd'),
              format(r.measuredAt, 'HH:mm'),
              r.name,
              roundDecimals(value, 2),
              u,
              r.note,
            ];
          }),
        );
      });
    },
  };
}

export type DataRepository = ReturnType<typeof createDataRepository>;
