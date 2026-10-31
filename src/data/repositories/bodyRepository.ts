/**
 * Body measurements. Values are stored canonically: kg for mass, cm for length, % for percent.
 */
import { and, asc, desc, eq, gte, lte } from 'drizzle-orm';
import { z } from 'zod';

import { METRIC_KINDS, type MetricKind } from '@/core/domain/enums';
import type { DateRange } from '@/core/analytics/analytics';
import { bodyMetricTypes, bodyMetrics } from '@/db/schema';
import { NotFoundError, ValidationError, fromZodIssues } from '@/lib/errors';
import { newId } from '@/lib/ids';
import { deleteStamp, insertStamp, updateStamp, type RepositoryContext } from './context';
import { live } from './shared';

export type MetricTypeView = {
  id: string;
  key: string | null;
  name: string;
  kind: MetricKind;
  isBuiltin: boolean;
  latest: { value: number; measuredAt: number } | null;
  previous: { value: number; measuredAt: number } | null;
};

export type MetricEntry = {
  id: string;
  typeId: string;
  value: number;
  measuredAt: number;
  note: string | null;
};

/** Plausible bounds per kind (canonical units) to catch typos like 800 kg. */
export const METRIC_BOUNDS: Record<MetricKind, { min: number; max: number }> = {
  mass: { min: 20, max: 400 },
  length: { min: 5, max: 300 },
  percent: { min: 1, max: 75 },
  other: { min: 0, max: 100000 },
};

const typeSchema = z.object({
  name: z.string().trim().min(1, 'Enter a name').max(60),
  kind: z.enum(METRIC_KINDS),
});

export function createBodyRepository(ctx: RepositoryContext) {
  async function typeOf(id: string) {
    const t = await ctx.gate.read((db) =>
      db
        .select()
        .from(bodyMetricTypes)
        .where(and(eq(bodyMetricTypes.id, id), live(bodyMetricTypes.deletedAt)))
        .get(),
    );
    if (!t) throw new NotFoundError('Measurement type', id);
    return t;
  }

  function validateValue(kind: MetricKind, value: number, measuredAt: number) {
    const b = METRIC_BOUNDS[kind];
    if (!Number.isFinite(value) || value < b.min || value > b.max) {
      throw new ValidationError(`Enter a value between ${b.min} and ${b.max}`, {
        value: 'Out of range',
      });
    }
    if (!Number.isFinite(measuredAt) || measuredAt > ctx.now() + 60_000) {
      throw new ValidationError('A measurement cannot be in the future', {
        measuredAt: 'In the future',
      });
    }
  }

  return {
    listTypes(): Promise<MetricTypeView[]> {
      return ctx.gate.read(async (db) => {
        const types = await db
          .select()
          .from(bodyMetricTypes)
          .where(live(bodyMetricTypes.deletedAt))
          .orderBy(asc(bodyMetricTypes.sortOrder), asc(bodyMetricTypes.createdAt))
          .all();
        const result: MetricTypeView[] = [];
        for (const t of types) {
          const last = await db
            .select({ value: bodyMetrics.value, measuredAt: bodyMetrics.measuredAt })
            .from(bodyMetrics)
            .where(and(eq(bodyMetrics.typeId, t.id), live(bodyMetrics.deletedAt)))
            .orderBy(desc(bodyMetrics.measuredAt))
            .limit(2)
            .all();
          result.push({
            id: t.id,
            key: t.key,
            name: t.name,
            kind: t.kind,
            isBuiltin: t.isBuiltin,
            latest: last[0] ?? null,
            previous: last[1] ?? null,
          });
        }
        return result;
      });
    },

    async createType(input: { name: string; kind: MetricKind }): Promise<string> {
      const parsed = typeSchema.safeParse(input);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const id = newId();
      await ctx.gate.write(async (tx) => {
        const clash = (
          await tx.select().from(bodyMetricTypes).where(live(bodyMetricTypes.deletedAt)).all()
        ).some((t) => t.name.toLowerCase() === parsed.data.name.toLowerCase());
        if (clash)
          throw new ValidationError('A measurement with this name exists', {
            name: 'Already exists',
          });
        await tx
          .insert(bodyMetricTypes)
          .values({
            id,
            isBuiltin: false,
            name: parsed.data.name,
            kind: parsed.data.kind,
            sortOrder: 100,
            ...insertStamp(ctx.now()),
          })
          .run();
      });
      ctx.bus.emit(['body_metric_types']);
      return id;
    },

    async deleteType(id: string): Promise<void> {
      const t = await typeOf(id);
      if (t.isBuiltin) throw new ValidationError('Built-in measurements cannot be deleted');
      await ctx.gate.write(async (tx) => {
        const now = ctx.now();
        await tx
          .update(bodyMetrics)
          .set(deleteStamp(now))
          .where(and(eq(bodyMetrics.typeId, id), live(bodyMetrics.deletedAt)))
          .run();
        await tx
          .update(bodyMetricTypes)
          .set(deleteStamp(now))
          .where(eq(bodyMetricTypes.id, id))
          .run();
      });
      ctx.bus.emit(['body_metric_types', 'body_metrics']);
    },

    /** measuredAt defaults to now (the repository clock). */
    async addEntry(
      typeId: string,
      value: number,
      measuredAt: number = ctx.now(),
      note: string | null = null,
    ): Promise<string> {
      const t = await typeOf(typeId);
      validateValue(t.kind, value, measuredAt);
      const id = newId();
      await ctx.gate.write((tx) =>
        tx
          .insert(bodyMetrics)
          .values({
            id,
            typeId,
            value,
            measuredAt,
            note: note?.trim() || null,
            ...insertStamp(ctx.now()),
          })
          .run(),
      );
      ctx.bus.emit(['body_metrics']);
      return id;
    },

    async updateEntry(id: string, value: number, measuredAt: number): Promise<void> {
      const entry = await ctx.gate.read((db) =>
        db
          .select()
          .from(bodyMetrics)
          .where(and(eq(bodyMetrics.id, id), live(bodyMetrics.deletedAt)))
          .get(),
      );
      if (!entry) throw new NotFoundError('Measurement', id);
      const t = await typeOf(entry.typeId);
      validateValue(t.kind, value, measuredAt);
      await ctx.gate.write((tx) =>
        tx
          .update(bodyMetrics)
          .set({ value, measuredAt, ...updateStamp(ctx.now()) })
          .where(eq(bodyMetrics.id, id))
          .run(),
      );
      ctx.bus.emit(['body_metrics']);
    },

    async deleteEntry(id: string): Promise<void> {
      await ctx.gate.write((tx) =>
        tx
          .update(bodyMetrics)
          .set(deleteStamp(ctx.now()))
          .where(and(eq(bodyMetrics.id, id), live(bodyMetrics.deletedAt)))
          .run(),
      );
      ctx.bus.emit(['body_metrics']);
    },

    entries(typeId: string, range?: DateRange): Promise<MetricEntry[]> {
      return ctx.gate.read((db) =>
        db
          .select({
            id: bodyMetrics.id,
            typeId: bodyMetrics.typeId,
            value: bodyMetrics.value,
            measuredAt: bodyMetrics.measuredAt,
            note: bodyMetrics.note,
          })
          .from(bodyMetrics)
          .where(
            and(
              eq(bodyMetrics.typeId, typeId),
              live(bodyMetrics.deletedAt),
              range ? gte(bodyMetrics.measuredAt, range.from) : undefined,
              range ? lte(bodyMetrics.measuredAt, range.to) : undefined,
            ),
          )
          .orderBy(asc(bodyMetrics.measuredAt))
          .all(),
      );
    },
  };
}

export type BodyRepository = ReturnType<typeof createBodyRepository>;
