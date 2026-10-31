import { sql } from 'drizzle-orm';
import { check, index, integer, real, sqliteTable, text } from 'drizzle-orm/sqlite-core';

import { METRIC_KINDS, type MetricKind } from '@/core/domain/enums';
import { id, syncColumns } from './columns';
import { inList } from './sqlUtil';

/** Built-in (body weight, body fat, waist, ...) and custom measurement types. */
export const bodyMetricTypes = sqliteTable(
  'body_metric_types',
  {
    id: id(),
    isBuiltin: integer('is_builtin', { mode: 'boolean' }).notNull().default(false),
    key: text('key'),
    name: text('name').notNull(),
    kind: text('kind').$type<MetricKind>().notNull(),
    sortOrder: integer('sort_order').notNull().default(0),
    ...syncColumns(),
  },
  (t) => [
    check('body_metric_types_kind', inList(t.kind, METRIC_KINDS)),
    check('body_metric_types_name_len', sql`length(trim(${t.name})) BETWEEN 1 AND 60`),
  ],
);

/** A measurement. value is canonical: kg for mass, cm for length, % for percent. */
export const bodyMetrics = sqliteTable(
  'body_metrics',
  {
    id: id(),
    typeId: text('type_id')
      .notNull()
      .references(() => bodyMetricTypes.id, { onDelete: 'cascade' }),
    value: real('value').notNull(),
    measuredAt: integer('measured_at').notNull(),
    note: text('note'),
    ...syncColumns(),
  },
  (t) => [
    index('body_metrics_type_time_idx').on(t.typeId, t.measuredAt),
    check('body_metrics_value', sql`${t.value} >= 0 AND ${t.value} < 100000`),
  ],
);
