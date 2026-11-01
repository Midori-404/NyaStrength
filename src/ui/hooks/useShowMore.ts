import { useState } from 'react';

/** Pure: the first `count` items and how many remain. */
export function pageOf<T>(items: readonly T[], count: number) {
  const visible = items.slice(0, Math.max(0, count));
  return { visible, remaining: items.length - visible.length };
}

/**
 * Long lists inside a scrolling screen render a page at a time ("Show 30 more"), so a
 * screen with years of data stays fast to open and scroll.
 */
export function useShowMore<T>(items: readonly T[], pageSize = 30) {
  const [count, setCount] = useState(pageSize);
  const { visible, remaining } = pageOf(items, count);
  return {
    visible,
    remaining,
    nextPage: Math.min(pageSize, remaining),
    showMore: () => setCount((c) => c + pageSize),
  };
}
