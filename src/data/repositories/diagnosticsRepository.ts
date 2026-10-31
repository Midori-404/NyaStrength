import { and, count, eq, isNull } from 'drizzle-orm';

import { appliedMigrationCount } from '@/db/migrate';
import { exercises } from '@/db/schema';
import { readSeedVersion } from '@/db/seed/seed';
import type { RepositoryContext } from './context';

export type DatabaseInfo = {
  migrationsApplied: number;
  seedVersion: number | null;
  builtinExercises: number;
  customExercises: number;
};

/** Read-only health information shown in Settings so a device install can be verified. */
export function createDiagnosticsRepository(ctx: RepositoryContext) {
  return {
    getDatabaseInfo(): Promise<DatabaseInfo> {
      return ctx.gate.read(async (db) => {
        const builtin = await db
          .select({ n: count() })
          .from(exercises)
          .where(eq(exercises.isBuiltin, true))
          .get();
        const custom = await db
          .select({ n: count() })
          .from(exercises)
          .where(and(eq(exercises.isBuiltin, false), isNull(exercises.deletedAt)))
          .get();
        return {
          migrationsApplied: await appliedMigrationCount(db),
          seedVersion: await readSeedVersion(db),
          builtinExercises: builtin?.n ?? 0,
          customExercises: custom?.n ?? 0,
        };
      });
    },
  };
}
