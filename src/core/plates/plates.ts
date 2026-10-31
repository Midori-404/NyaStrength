/**
 * Olympic barbell plate calculator.
 *
 * Solves a BOUNDED knapsack per side: which plates (respecting how many pairs the user owns)
 * sum exactly to (target − bar − 2 × collar) / 2, using as few plates as possible, preferring
 * heavier plates among equally short solutions (the way people actually load a bar).
 *
 * Greedy "largest plate first" is NOT used because it fails with limited inventories, e.g.
 * 20 kg per side with only 15 kg and 10 kg plates (greedy takes 15 and gets stuck; the answer
 * is 10 + 10).
 *
 * All arithmetic is done in integer units (1/1000 of the unit, reduced by the GCD of the
 * plate sizes) so 1.25, 0.5 and pound plates never suffer floating-point drift.
 */

export type PlateSpec = { weight: number; pairs: number };

export type PlateInput = {
  target: number;
  barWeight: number;
  /** Weight of ONE collar; two are used. 0 when collars are not counted. */
  collarWeight: number;
  plates: readonly PlateSpec[];
};

export type PlateCount = { weight: number; count: number };

export type Loading = {
  /** Plates on ONE side, heaviest first, one entry per physical plate. */
  perSide: number[];
  /** Same plates grouped: [{ weight: 20, count: 2 }, ...]. */
  grouped: PlateCount[];
  /** Total bar weight including bar and collars. */
  total: number;
};

export type PlateResult =
  | { kind: 'exact'; loading: Loading }
  | { kind: 'inexact'; requested: number; below: Loading | null; above: Loading | null }
  | { kind: 'invalid'; reason: 'not_a_number' | 'below_bar'; minimum: number };

const SCALE = 1000;
const INF = Number.MAX_SAFE_INTEGER;

function gcd(a: number, b: number): number {
  let x = Math.abs(a);
  let y = Math.abs(b);
  while (y) [x, y] = [y, x % y];
  return x;
}

const toUnits = (value: number) => Math.round(value * SCALE);
const fromUnits = (units: number) => Math.round(units) / SCALE;

/** Merge duplicate denominations, drop empty ones, sort heaviest first. */
export function normalisePlates(plates: readonly PlateSpec[]): PlateSpec[] {
  const byUnits = new Map<number, number>();
  for (const p of plates) {
    if (!Number.isFinite(p.weight) || p.weight <= 0 || !Number.isFinite(p.pairs) || p.pairs <= 0) {
      continue;
    }
    const u = toUnits(p.weight);
    if (u <= 0) continue;
    byUnits.set(u, (byUnits.get(u) ?? 0) + Math.floor(p.pairs));
  }
  return [...byUnits.entries()]
    .sort((a, b) => b[0] - a[0])
    .map(([u, pairs]) => ({ weight: fromUnits(u), pairs }));
}

export function calculatePlates(input: PlateInput): PlateResult {
  const { target, barWeight, collarWeight } = input;
  const base = barWeight + 2 * collarWeight;
  if (![target, barWeight, collarWeight].every(Number.isFinite)) {
    return { kind: 'invalid', reason: 'not_a_number', minimum: base };
  }
  const loadUnits = toUnits(target) - toUnits(base);
  if (loadUnits < 0) return { kind: 'invalid', reason: 'below_bar', minimum: base };

  const plates = normalisePlates(input.plates);
  const units = plates.map((p) => toUnits(p.weight));
  const step = units.reduce((g, u) => gcd(g, u), 0) || 1; // plate resolution (units)
  const counts = plates.map((p) => p.pairs);
  const denoms = units.map((u) => u / step);

  // Per-side target in "steps"; may be fractional when not exactly loadable.
  const sideExact = loadUnits / 2 / step;
  const largest = denoms[0] ?? 0;
  const maxReachable = denoms.reduce((sum, d, i) => sum + d * (counts[i] ?? 0), 0);
  const limit = Math.min(maxReachable, Math.ceil(sideExact) + largest);

  // best[i][a]: fewest plates to make `a` using denominations i..n-1 (suffix DP).
  const n = denoms.length;
  const best: Int32Array[] = Array.from({ length: n + 1 }, () =>
    new Int32Array(limit + 1).fill(-1),
  );
  const get = (i: number, a: number) => {
    const v = best[i]![a]!;
    return v < 0 ? INF : v;
  };
  best[n]![0] = 0;
  for (let i = n - 1; i >= 0; i--) {
    const d = denoms[i]!;
    const c = counts[i]!;
    for (let a = 0; a <= limit; a++) {
      let min = INF;
      for (let k = 0; k <= c && k * d <= a; k++) {
        const rest = get(i + 1, a - k * d);
        if (rest !== INF && rest + k < min) min = rest + k;
      }
      best[i]![a] = min === INF ? -1 : min;
    }
  }

  const reachable = (a: number) => a >= 0 && a <= limit && get(0, a) !== INF;

  const build = (a: number): Loading => {
    const perSide: number[] = [];
    let remaining = a;
    for (let i = 0; i < n; i++) {
      const d = denoms[i]!;
      const target_ = get(i, remaining);
      // Heaviest-first: take as many of this plate as still allows an optimal finish.
      for (let k = Math.min(counts[i]!, Math.floor(remaining / d)); k >= 0; k--) {
        const rest = get(i + 1, remaining - k * d);
        if (rest !== INF && rest + k === target_) {
          for (let j = 0; j < k; j++) perSide.push(plates[i]!.weight);
          remaining -= k * d;
          break;
        }
      }
    }
    const grouped: PlateCount[] = [];
    for (const w of perSide) {
      const last = grouped[grouped.length - 1];
      if (last && last.weight === w) last.count += 1;
      else grouped.push({ weight: w, count: 1 });
    }
    return { perSide, grouped, total: fromUnits(toUnits(base) + 2 * a * step) };
  };

  if (Number.isInteger(sideExact) && reachable(sideExact)) {
    return { kind: 'exact', loading: build(sideExact) };
  }

  let below: Loading | null = null;
  for (let a = Math.min(Math.floor(sideExact), limit); a >= 0; a--) {
    if (reachable(a)) {
      below = build(a);
      break;
    }
  }
  let above: Loading | null = null;
  for (let a = Math.ceil(sideExact); a <= limit; a++) {
    if (a > sideExact && reachable(a)) {
      above = build(a);
      break;
    }
  }
  return { kind: 'inexact', requested: target, below, above };
}

/** Standard bar options shown in the calculator, by unit. */
export const BAR_PRESETS = {
  kg: [20, 15, 10, 7],
  lb: [45, 35, 25, 15],
} as const;

/** Competition collars weigh 2.5 kg each; common spring collars are negligible. */
export const COLLAR_PRESETS = { kg: 2.5, lb: 5 } as const;
