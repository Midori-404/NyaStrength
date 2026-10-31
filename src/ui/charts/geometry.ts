/**
 * Pure chart geometry (no React): scales, paths, bar shapes and hit-testing.
 */
import { niceTicks } from '@/core/analytics/analytics';

export type Point = { x: number; y: number };
export type Box = {
  left: number;
  right: number;
  top: number;
  bottom: number;
  width: number;
  height: number;
};

export function plotBox(
  width: number,
  height: number,
  pad = { left: 44, right: 14, top: 14, bottom: 24 },
): Box {
  return {
    left: pad.left,
    right: Math.max(pad.left + 1, width - pad.right),
    top: pad.top,
    bottom: Math.max(pad.top + 1, height - pad.bottom),
    width: Math.max(1, width - pad.left - pad.right),
    height: Math.max(1, height - pad.top - pad.bottom),
  };
}

export function scale(d0: number, d1: number, r0: number, r1: number) {
  const span = d1 - d0 || 1;
  return (v: number) => r0 + ((v - d0) / span) * (r1 - r0);
}

/** Y ticks + scale for a set of values. Zero-based when the data is non-negative and near zero. */
export function yAxis(values: readonly number[], box: Box, zeroBased: boolean, integer = false) {
  const min = values.length ? Math.min(...values) : 0;
  const max = values.length ? Math.max(...values) : 1;
  const ticks = niceTicks(zeroBased ? Math.min(0, min) : min, max, 4, integer);
  const lo = ticks[0]!;
  const hi = ticks[ticks.length - 1]!;
  return { ticks, y: scale(lo, hi, box.bottom, box.top) };
}

export function linePath(points: readonly Point[]): string {
  return points
    .map((p, i) => `${i === 0 ? 'M' : 'L'}${p.x.toFixed(2)},${p.y.toFixed(2)}`)
    .join(' ');
}

export function areaPath(points: readonly Point[], baseline: number): string {
  if (points.length === 0) return '';
  const first = points[0]!;
  const last = points[points.length - 1]!;
  return `${linePath(points)} L${last.x.toFixed(2)},${baseline.toFixed(2)} L${first.x.toFixed(2)},${baseline.toFixed(2)} Z`;
}

/** Column with a rounded top (radius r) and a square bottom on the baseline. */
export function columnPath(x: number, width: number, top: number, baseline: number, r = 4): string {
  const h = baseline - top;
  if (h <= 0 || width <= 0) return '';
  const rr = Math.min(r, width / 2, h);
  return [
    `M${x},${baseline}`,
    `L${x},${top + rr}`,
    `Q${x},${top} ${x + rr},${top}`,
    `L${x + width - rr},${top}`,
    `Q${x + width},${top} ${x + width},${top + rr}`,
    `L${x + width},${baseline}`,
    'Z',
  ].join(' ');
}

/** Column layout: ≤ 24 px bars centred in equal slots, with at least a 2 px gap. */
export function columnLayout(count: number, box: Box) {
  const slot = box.width / Math.max(1, count);
  const barWidth = Math.max(1, Math.min(24, slot - 2));
  return {
    slot,
    barWidth,
    x: (i: number) => box.left + i * slot + (slot - barWidth) / 2,
    center: (i: number) => box.left + i * slot + slot / 2,
  };
}

/** Index of the point whose x is closest to `x` (points sorted by x). */
export function nearestIndex(xs: readonly number[], x: number): number {
  if (xs.length === 0) return -1;
  let lo = 0;
  let hi = xs.length - 1;
  while (lo < hi) {
    const mid = (lo + hi) >> 1;
    if (xs[mid]! < x) lo = mid + 1;
    else hi = mid;
  }
  if (lo > 0 && Math.abs(xs[lo - 1]! - x) <= Math.abs(xs[lo]! - x)) return lo - 1;
  return lo;
}

/** Keeps a tooltip of `width` inside [0, total]. */
export function clampTooltip(center: number, width: number, total: number): number {
  return Math.max(0, Math.min(total - width, center - width / 2));
}
