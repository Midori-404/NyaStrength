import { useMemo, useState } from 'react';

import { rangeFor, type DateRange } from '@/core/analytics/analytics';
import { useToday } from '@/lib/hooks/useToday';
import type { RangeValue } from '@/ui';

/**
 * Date-range state for analytics screens. The resolved range is stable for the whole day
 * (ranges end at today's 23:59:59.999), so query keys don't churn on every render.
 */
export function useRange(initial: RangeValue['key'] = '90d') {
  const [value, setValue] = useState<RangeValue>({ key: initial, custom: null });
  const today = useToday();
  const range: DateRange = useMemo(
    () =>
      value.key === 'custom' && value.custom
        ? value.custom
        : rangeFor(value.key === 'custom' ? 'all' : value.key, today),
    [value, today],
  );
  return { value, setValue, range };
}
