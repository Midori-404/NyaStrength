import { endOfDay } from 'date-fns';
import { useEffect, useState } from 'react';

/**
 * The current time, fixed for the rest of the day (re-renders shortly after midnight).
 * Keeps render pure and date-based query keys stable throughout the day.
 */
export function useToday(): number {
  const [now, setNow] = useState(() => Date.now());
  useEffect(() => {
    const untilMidnight = endOfDay(now).getTime() - now + 1000;
    const handle = setTimeout(() => setNow(Date.now()), untilMidnight);
    return () => clearTimeout(handle);
  }, [now]);
  return now;
}
