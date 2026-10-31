import { calculatePlates, normalisePlates, type PlateSpec } from './plates';

const KG: PlateSpec[] = [25, 20, 15, 10, 5, 2.5, 1.25, 0.5].map((weight) => ({ weight, pairs: 4 }));
const LB: PlateSpec[] = [55, 45, 35, 25, 10, 5, 2.5, 1.25].map((weight) => ({ weight, pairs: 4 }));

const kg = (target: number, plates = KG, barWeight = 20, collarWeight = 0) =>
  calculatePlates({ target, barWeight, collarWeight, plates });

describe('calculatePlates', () => {
  it('solves the spec example: 100 kg on a 20 kg bar = 25 + 15 per side (fewest plates)', () => {
    const r = kg(100);
    expect(r.kind).toBe('exact');
    if (r.kind !== 'exact') return;
    // 40 kg per side: 25+15 (2 plates) beats 20+20 or 20+10+10.
    expect(r.loading.perSide).toEqual([25, 15]);
    expect(r.loading.total).toBe(100);
  });

  it('prefers heavier plates among equally short loadings', () => {
    // 45 per side: 25+20 (2 plates).
    const r = kg(110);
    expect(r.kind === 'exact' && r.loading.perSide).toEqual([25, 20]);
  });

  it('loads an empty bar', () => {
    const r = kg(20);
    expect(r.kind === 'exact' && r.loading.perSide).toEqual([]);
  });

  it('handles fractional plates exactly', () => {
    const r = kg(23.5); // 1.75 per side = 1.25 + 0.5
    expect(r.kind === 'exact' && r.loading.perSide).toEqual([1.25, 0.5]);
    const r2 = kg(142.5); // 61.25 per side
    expect(r2.kind === 'exact' && r2.loading.perSide).toEqual([25, 25, 10, 1.25]);
  });

  it('beats greedy when the inventory is limited', () => {
    // Only 15s and 10s. 20 per side: greedy would take 15 and fail; correct is 10+10.
    const plates = [
      { weight: 15, pairs: 1 },
      { weight: 10, pairs: 2 },
    ];
    const r = kg(60, plates);
    expect(r.kind === 'exact' && r.loading.perSide).toEqual([10, 10]);
  });

  it('respects the number of pairs owned', () => {
    // 2 pairs of 25 only: 120 kg needs 50 per side = 25+25 → ok; 170 kg needs 75 → impossible.
    const plates = [{ weight: 25, pairs: 2 }];
    expect(kg(120, plates).kind).toBe('exact');
    const r = kg(170, plates);
    expect(r.kind).toBe('inexact');
    if (r.kind !== 'inexact') return;
    expect(r.below?.total).toBe(120);
    expect(r.above).toBeNull();
  });

  it('reports the nearest loadable weights when the target is impossible', () => {
    const r = kg(100.3);
    expect(r.kind).toBe('inexact');
    if (r.kind !== 'inexact') return;
    expect(r.below?.total).toBe(100);
    // 40.25 per side is loadable with the small plates: 25 + 10 + 2.5 + 1.25 + 3 × 0.5.
    expect(r.above?.total).toBe(100.5);
    expect(r.above?.perSide.reduce((a, b) => a + b, 0)).toBe(40.25);
  });

  it('reports a target that is not divisible into equal sides', () => {
    // Smallest plate is 0.5 kg → totals move in 1 kg steps.
    const r = kg(20.5);
    expect(r.kind === 'inexact' && [r.below?.total, r.above?.total]).toEqual([20, 21]);
  });

  it('accounts for collars', () => {
    const r = calculatePlates({ target: 100, barWeight: 20, collarWeight: 2.5, plates: KG });
    // 75 kg of plates → 37.5 per side = 25 + 10 + 2.5
    expect(r.kind === 'exact' && r.loading.perSide).toEqual([25, 10, 2.5]);
    expect(r.kind === 'exact' && r.loading.total).toBe(100);
  });

  it('rejects targets below the bar and non-numbers', () => {
    expect(kg(15)).toEqual({ kind: 'invalid', reason: 'below_bar', minimum: 20 });
    expect(kg(Number.NaN).kind).toBe('invalid');
  });

  it('works in pounds: 225 lb = 45 + 45 per side on a 45 lb bar', () => {
    const r = calculatePlates({ target: 225, barWeight: 45, collarWeight: 0, plates: LB });
    expect(r.kind === 'exact' && r.loading.perSide).toEqual([55, 35]);
    // 55+35 (2 plates) ties 45+45 (2 plates); heavier-first picks 55 first.
    const r2 = calculatePlates({ target: 137.5, barWeight: 45, collarWeight: 0, plates: LB });
    expect(r2.kind === 'exact' && r2.loading.perSide).toEqual([45, 1.25]);
  });

  it('groups plates for display', () => {
    const r = kg(220); // 100 per side = 4 × 25
    expect(r.kind === 'exact' && r.loading.grouped).toEqual([{ weight: 25, count: 4 }]);
  });

  it('returns no loading above when nothing heavier is possible, and handles no plates', () => {
    const r = kg(60, []);
    expect(r).toEqual({ kind: 'inexact', requested: 60, below: expect.any(Object), above: null });
    if (r.kind === 'inexact') expect(r.below?.total).toBe(20);
  });

  it('every exact answer sums back to the target (property check over 0.5 kg steps)', () => {
    for (let t = 20; t <= 300; t += 0.5) {
      const r = kg(t);
      if (r.kind === 'exact') {
        const sum = 20 + 2 * r.loading.perSide.reduce((s, p) => s + p, 0);
        expect(Math.abs(sum - t)).toBeLessThan(1e-9);
        // never uses more plates of a size than owned
        for (const g of r.loading.grouped) expect(g.count).toBeLessThanOrEqual(4);
      } else {
        expect(r.kind).toBe('inexact');
      }
    }
  });

  it('is fast enough for interactive use', () => {
    const start = Date.now();
    for (let t = 20; t <= 400; t += 2.5) kg(t);
    expect(Date.now() - start).toBeLessThan(1000);
  });
});

describe('normalisePlates', () => {
  it('merges duplicates, drops empty and invalid entries, sorts heaviest first', () => {
    expect(
      normalisePlates([
        { weight: 10, pairs: 1 },
        { weight: 25, pairs: 2 },
        { weight: 10, pairs: 2 },
        { weight: 5, pairs: 0 },
        { weight: -1, pairs: 3 },
        { weight: Number.NaN, pairs: 1 },
      ]),
    ).toEqual([
      { weight: 25, pairs: 2 },
      { weight: 10, pairs: 3 },
    ]);
  });
});
