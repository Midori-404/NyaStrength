import { eq } from 'drizzle-orm';
import type { z } from 'zod';

import { appKv } from '@/db/schema';
import type { RepositoryContext } from './context';

/**
 * Device-local key/value storage backed by SQLite (survives restarts, never synced).
 * Values are validated with a zod schema on read; invalid or missing values return null.
 */
export function createKvRepository(ctx: RepositoryContext) {
  return {
    async get<T>(key: string, schema: z.ZodType<T>): Promise<T | null> {
      const row = await ctx.gate.read((db) =>
        db.select().from(appKv).where(eq(appKv.key, key)).get(),
      );
      if (!row) return null;
      const parsed = schema.safeParse(row.value);
      return parsed.success ? parsed.data : null;
    },

    async set(key: string, value: unknown): Promise<void> {
      await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        await tx
          .insert(appKv)
          .values({ key, value, updatedAt: now })
          .onConflictDoUpdate({ target: appKv.key, set: { value, updatedAt: now } })
          .run();
      });
      ctx.bus.emit(['app_kv']);
    },

    async delete(key: string): Promise<void> {
      await ctx.gate.write((tx) => tx.delete(appKv).where(eq(appKv.key, key)).run());
      ctx.bus.emit(['app_kv']);
    },
  };
}

export type KvRepository = ReturnType<typeof createKvRepository>;
