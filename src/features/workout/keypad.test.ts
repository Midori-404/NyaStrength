import { toKg } from '@/core/units/units';
import {
  applyKey,
  conversionHint,
  fieldSpec,
  nextField,
  parseBuffer,
  sameAsStored,
  stepBuffer,
  switchEntryUnit,
  toBuffer,
  toPatch,
  type Key,
} from './keypad';

const weight = fieldSpec('weight', 'kg', 2.5);
const reps = fieldSpec('reps', 'kg', 2.5);
const rpe = fieldSpec('rpe', 'kg', 2.5);

const type = (keys: Key[], spec = weight, start = '', fresh = true) =>
  keys.reduce((buf, k, i) => applyKey(buf, k, fresh && i === 0, spec), start);

describe('keypad', () => {
  it('replaces the old value on the first key after focus', () => {
    expect(applyKey('80', '9', true, weight)).toBe('9');
    expect(applyKey('80', '9', false, weight)).toBe('809');
    expect(applyKey('80', 'backspace', true, weight)).toBe('');
    expect(applyKey('80', 'backspace', false, weight)).toBe('8');
  });

  it('types decimals within limits', () => {
    expect(type(['8', '2', '.', '5'])).toBe('82.5');
    expect(type(['.', '5'])).toBe('0.5');
    expect(type(['1', '.', '2', '5', '5'])).toBe('1.25');
    expect(type(['1', '.', '.', '2'])).toBe('1.2');
    expect(type(['0', '7'])).toBe('7');
  });

  it('refuses decimals for whole-number fields and caps length', () => {
    expect(type(['1', '.', '2'], reps)).toBe('12');
    expect(type(['1', '2', '3', '4', '5'], reps)).toBe('1234');
    expect(type(['8', '.', '5', '5'], rpe)).toBe('8.5');
  });

  it('parses within bounds', () => {
    expect(parseBuffer('82.5', weight)).toBe(82.5);
    expect(parseBuffer('', weight)).toBeNull();
    expect(parseBuffer('.', weight)).toBeNull();
    expect(parseBuffer('2001', weight)).toBeNull();
    expect(parseBuffer('11', fieldSpec('rir', 'kg', 1))).toBeNull();
    expect(parseBuffer('0.5', rpe)).toBeNull();
  });

  it('steps from the buffer or the suggestion, clamped', () => {
    expect(stepBuffer('80', 1, weight, null)).toBe('82.5');
    expect(stepBuffer('', 1, weight, 100)).toBe('102.5');
    expect(stepBuffer('1', -1, weight, null)).toBe('0');
    expect(stepBuffer('', -1, reps, 8)).toBe('7');
    expect(stepBuffer('10', 1, rpe, null)).toBe('10');
    expect(stepBuffer('8', -1, rpe, null)).toBe('7.5');
  });

  it('converts pounds to kilograms on commit and back for display', () => {
    const values = {
      weightKg: toKg(225, 'lb'),
      reps: 5,
      rir: null,
      rpe: 8.5,
      durationSeconds: null,
    };
    expect(toBuffer('weight', values, 'lb')).toBe('225');
    expect(toBuffer('weight', values, 'kg')).toBe('102.06');
    expect(toBuffer('rpe', values, 'kg')).toBe('8.5');
    expect(toBuffer('rir', values, 'kg')).toBe('');
    expect(toPatch('weight', 225, 'lb').weightKg).toBeCloseTo(102.05828325, 8);
    expect(toPatch('reps', 8, 'lb')).toEqual({ reps: 8 });
  });

  it('moves to the next visible field', () => {
    expect(nextField('weight', ['weight', 'reps', 'rir'])).toBe('reps');
    expect(nextField('rir', ['weight', 'reps', 'rir'])).toBeNull();
  });
});

describe('entering a weight in the other unit', () => {
  it('converts an untouched value and keeps typed digits', () => {
    expect(switchEntryUnit('100', true, 'kg', 'lb')).toBe('220.46');
    expect(switchEntryUnit('225', true, 'lb', 'kg')).toBe('102.06');
    // Already typed: the number stays, now meaning the other unit.
    expect(switchEntryUnit('225', false, 'kg', 'lb')).toBe('225');
    expect(switchEntryUnit('', true, 'kg', 'lb')).toBe('');
    expect(switchEntryUnit('100', true, 'kg', 'kg')).toBe('100');
  });

  it('shows what the entry means in the workout unit', () => {
    expect(conversionHint('225', 'lb', 'kg')).toBe('= 102.06 kg');
    expect(conversionHint('100', 'kg', 'lb')).toBe('= 220.46 lb');
    expect(conversionHint('100', 'kg', 'kg')).toBeNull();
    expect(conversionHint('', 'lb', 'kg')).toBeNull();
  });

  it('225 lb is stored exactly and reads back as 225 lb', () => {
    const patch = toPatch('weight', 225, 'lb');
    expect(patch).toEqual({ weightKg: 102.05828325 });
    const stored = {
      weightKg: toKg(225, 'lb'),
      reps: null,
      rir: null,
      rpe: null,
      durationSeconds: null,
    };
    expect(toBuffer('weight', stored, 'lb')).toBe('225');
    expect(toBuffer('weight', stored, 'kg')).toBe('102.06');
  });

  it('an unchanged value is not rewritten (no rounding drift)', () => {
    const storedKg = 102.05828325; // entered as 225 lb
    // Opened and closed in a kg workout: the keypad shows 102.06.
    expect(sameAsStored(102.06, storedKg, 2)).toBe(true);
    // Switched to lb and back without typing.
    const lb = switchEntryUnit('102.06', true, 'kg', 'lb');
    expect(sameAsStored(Number(lb), 225, 2)).toBe(true);
    expect(sameAsStored(102.5, storedKg, 2)).toBe(false);
    expect(sameAsStored(null, null, 2)).toBe(true);
    expect(sameAsStored(null, 5, 0)).toBe(false);
  });
});
