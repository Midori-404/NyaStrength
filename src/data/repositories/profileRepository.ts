import { eq } from 'drizzle-orm';

import type { E1rmFormula, UnitSystem } from '@/core/domain/enums';
import { profileUpdateSchema, type ProfileUpdate } from '@/core/domain/profile';
import {
  parseEquipmentSettings,
  parseTrainingPreferences,
  type EquipmentSettings,
  type TrainingPreferences,
} from '@/core/domain/settings';
import { profile } from '@/db/schema';
import { PROFILE_ID } from '@/db/seed/builtins';
import { ensureProfile } from '@/db/seed/seed';
import type { Queryable } from '@/db/types';
import { fromZodIssues } from '@/lib/errors';
import { updateStamp, type RepositoryContext } from './context';

export type Profile = {
  displayName: string | null;
  unitSystem: UnitSystem;
  heightCm: number | null;
  birthYear: number | null;
  defaultRestSeconds: number;
  e1rmFormula: E1rmFormula;
  suggestionsEnabled: boolean;
  weekStartsOn: 0 | 1 | 6;
  equipment: EquipmentSettings;
  trainingPrefs: TrainingPreferences;
  updatedAt: number;
};

type ProfileRow = typeof profile.$inferSelect;

function toProfile(row: ProfileRow): Profile {
  return {
    displayName: row.displayName,
    unitSystem: row.unitSystem,
    heightCm: row.heightCm,
    birthYear: row.birthYear,
    defaultRestSeconds: row.defaultRestSeconds,
    e1rmFormula: row.e1rmFormula,
    suggestionsEnabled: row.suggestionsEnabled,
    weekStartsOn: row.weekStartsOn === 0 || row.weekStartsOn === 6 ? row.weekStartsOn : 1,
    // JSON columns are validated on read so a corrupt value can never crash the app.
    equipment: parseEquipmentSettings(row.equipment),
    trainingPrefs: parseTrainingPreferences(row.trainingPrefs),
    updatedAt: row.updatedAt,
  };
}

async function readRow(db: Queryable, now: number): Promise<ProfileRow> {
  const select = () => db.select().from(profile).where(eq(profile.id, PROFILE_ID)).get();
  let row = await select();
  if (!row) {
    await ensureProfile(db, now);
    row = await select();
  }
  if (!row) throw new Error('Profile row could not be created');
  return row;
}

export function createProfileRepository(ctx: RepositoryContext) {
  return {
    async get(): Promise<Profile> {
      // write(): the row is (re)created if missing, which needs a transaction.
      return toProfile(await ctx.gate.write((tx) => readRow(tx, ctx.now())));
    },

    /** Validates and applies a partial update. Throws ValidationError on bad input. */
    async update(patch: ProfileUpdate): Promise<Profile> {
      const parsed = profileUpdateSchema.safeParse(patch);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const changes = parsed.data;
      const row = await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        await readRow(tx, now);
        if (Object.keys(changes).length > 0) {
          await tx
            .update(profile)
            .set({ ...changes, ...updateStamp(now) })
            .where(eq(profile.id, PROFILE_ID))
            .run();
        }
        return readRow(tx, now);
      });
      if (Object.keys(changes).length > 0) ctx.bus.emit(['profile']);
      return toProfile(row);
    },

    /**
     * Changes some training preferences, merged into the stored ones inside the transaction,
     * so quick successive changes (each starting from an older copy) never undo each other.
     */
    async updateTrainingPrefs(patch: Partial<TrainingPreferences>): Promise<Profile> {
      const row = await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        const current = parseTrainingPreferences((await readRow(tx, now)).trainingPrefs);
        const parsed = profileUpdateSchema.safeParse({
          trainingPrefs: { ...current, ...patch },
        });
        if (!parsed.success) throw fromZodIssues(parsed.error.issues);
        await tx
          .update(profile)
          .set({ ...parsed.data, ...updateStamp(now) })
          .where(eq(profile.id, PROFILE_ID))
          .run();
        return readRow(tx, now);
      });
      ctx.bus.emit(['profile']);
      return toProfile(row);
    },
  };
}

export type ProfileRepository = ReturnType<typeof createProfileRepository>;
