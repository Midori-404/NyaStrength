import { toKg } from '../units/units';
import { formatOptions, suggestNext, type RecentSet, type SuggestionInput } from './overload';

const s = (weightKg: number | null, reps: number, extra: Partial<RecentSet> = {}): RecentSet => ({
  setType: 'working',
  weightKg,
  reps,
  rir: null,
  ...extra,
});
const base: Omit<SuggestionInput, 'recent'> = {
  loadType: 'weight_reps',
  repsMin: 8,
  repsMax: 12,
  targetRir: null,
  step: 2.5,
  unit: 'kg',
};
const suggest = (recent: RecentSet[][], patch: Partial<SuggestionInput> = {}) =>
  suggestNext({
    ...base,
    ...patch,
    recent: recent.map((sets, i) => ({ performedAt: 100 - i, sets })),
  });

describe('progressive overload suggestions', () => {
  it('reproduces the spec example: 80×9 → 80×10 or 82.5×8', () => {
    const r = suggest([[s(80, 9)]])!;
    expect(r.kind).toBe('add_reps');
    expect(formatOptions(r, 'kg')).toBe('80 kg × 10 or 82.5 kg × 8');
  });

  it('adds weight once every top set reaches the top of the range', () => {
    const r = suggest([[s(80, 12), s(80, 12), s(80, 12)]])!;
    expect(r.kind).toBe('increase_weight');
    expect(r.options).toEqual([{ weightKg: 82.5, reps: 8 }]);
  });

  it('the weakest set governs: one set short of the top means add reps', () => {
    const r = suggest([[s(80, 12), s(80, 12), s(80, 10)]])!;
    expect(r.kind).toBe('add_reps');
    expect(r.options[0]).toEqual({ weightKg: 80, reps: 11 });
  });

  it('uses the top working weight and ignores warm-ups and back-off sets', () => {
    const r = suggest([[s(60, 10, { setType: 'warmup' }), s(100, 8), s(80, 12)]])!;
    expect(r.options[0]).toEqual({ weightKg: 100, reps: 9 });
  });

  it('holds the weight when the top was reached below the RIR target', () => {
    const r = suggest([[s(80, 12, { rir: 0 })]], { targetRir: 1 })!;
    expect(r.kind).toBe('repeat');
    expect(r.options[0]).toEqual({ weightKg: 80, reps: 12 });
    expect(suggest([[s(80, 12, { rir: 2 })]], { targetRir: 1 })!.kind).toBe('increase_weight');
  });

  it('repeats after one miss and deloads after two at the same weight', () => {
    expect(suggest([[s(100, 6)], [s(97.5, 9)]])!.kind).toBe('repeat');
    const d = suggest([[s(100, 6)], [s(100, 7)]])!;
    expect(d.kind).toBe('deload');
    expect(d.options[0]).toEqual({ weightKg: 90, reps: 8 });
  });

  it('works in pounds with 5 lb steps', () => {
    const r = suggest([[s(toKg(225, 'lb'), 12)]], { unit: 'lb', step: 5 })!;
    expect(formatOptions(r, 'lb')).toBe('230 lb × 8');
  });

  it('bodyweight exercises get rep targets only; timed exercises none', () => {
    const r = suggest([[s(null, 10), s(null, 8)]], { loadType: 'bodyweight_reps' })!;
    expect(r.options).toEqual([{ weightKg: null, reps: 9 }]);
    expect(formatOptions(r, 'kg')).toBe('9 reps');
    expect(suggest([[s(null, 1)]], { loadType: 'duration' })).toBeNull();
  });

  it('no suggestion without recorded history', () => {
    expect(suggest([])).toBeNull();
    expect(suggest([[s(80, 10, { setType: 'warmup' })]])).toBeNull();
  });
});
