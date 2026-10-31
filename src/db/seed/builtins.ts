import type { MetricKind } from '@/core/domain/enums';
import { builtinIds } from '@/lib/deterministicIds';

export const BUILTIN_METRIC_TYPES: { key: string; name: string; kind: MetricKind }[] = [
  { key: 'body_weight', name: 'Body Weight', kind: 'mass' },
  { key: 'body_fat', name: 'Body Fat', kind: 'percent' },
  { key: 'waist', name: 'Waist', kind: 'length' },
  { key: 'chest', name: 'Chest', kind: 'length' },
  { key: 'arm', name: 'Arm', kind: 'length' },
  { key: 'thigh', name: 'Thigh', kind: 'length' },
];

export const BODY_WEIGHT_TYPE_ID = builtinIds.metricType('body_weight');

/** Local id of the single profile row. Mapped to auth.users.id by the sync layer. */
export const PROFILE_ID = 'me';

/**
 * Bump when built-in seed content changes (exercise data, metric types) so existing
 * installs re-apply the seed on next launch. User data is never touched by seeding.
 */
export const SEED_VERSION = 1;
