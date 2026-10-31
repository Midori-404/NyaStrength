import {
  CM_PER_IN,
  KG_PER_LB,
  defaultIncrement,
  displayWeight,
  formatLargeNumber,
  formatNumber,
  formatVolume,
  formatWeight,
  fromCm,
  fromKg,
  parseDecimalInput,
  parseRepsInput,
  parseWeightInput,
  roundDecimals,
  roundToStep,
  stepWeightKg,
  toCm,
  toKg,
} from './units';

describe('weight conversion', () => {
  it('uses the exact international pound', () => {
    expect(KG_PER_LB).toBe(0.45359237);
    expect(toKg(1, 'lb')).toBe(0.45359237);
  });

  it('is identity for kg', () => {
    expect(toKg(102.5, 'kg')).toBe(102.5);
    expect(fromKg(102.5, 'kg')).toBe(102.5);
  });

  it('converts common plate-loaded pound values to kg', () => {
    expect(toKg(45, 'lb')).toBeCloseTo(20.41165665, 8);
    expect(toKg(225, 'lb')).toBeCloseTo(102.05828325, 8);
    expect(toKg(315, 'lb')).toBeCloseTo(142.8815966, 6);
  });

  it('round-trips every 0.25 lb value from 0 to 1000 lb losslessly for display', () => {
    for (let lb = 0; lb <= 1000; lb += 0.25) {
      expect(displayWeight(toKg(lb, 'lb'), 'lb')).toBe(formatNumber(lb));
    }
  });

  it('round-trips every 0.25 kg value through lb and back', () => {
    for (let kg = 0; kg <= 500; kg += 0.25) {
      expect(toKg(fromKg(kg, 'lb'), 'lb')).toBeCloseTo(kg, 9);
    }
  });

  it('displays 100 kg as 220.46 lb', () => {
    expect(displayWeight(100, 'lb')).toBe('220.46');
    expect(formatWeight(100, 'kg')).toBe('100 kg');
  });
});

describe('length conversion', () => {
  it('converts inches and centimetres exactly', () => {
    expect(CM_PER_IN).toBe(2.54);
    expect(toCm(10, 'in')).toBeCloseTo(25.4, 10);
    expect(fromCm(25.4, 'in')).toBeCloseTo(10, 10);
    expect(toCm(80, 'cm')).toBe(80);
  });
});

describe('rounding & formatting', () => {
  it('rounds without binary float artefacts', () => {
    expect(roundDecimals(1.005, 2)).toBe(1.01);
    expect(roundDecimals(2.675, 2)).toBe(2.68);
    expect(roundDecimals(-1.005, 2)).toBe(-1.01);
  });

  it('rounds to a step', () => {
    expect(roundToStep(101.3, 2.5)).toBe(102.5);
    expect(roundToStep(101.2, 2.5)).toBe(100);
    expect(roundToStep(3.1, 1.25)).toBe(2.5);
    expect(roundToStep(3.2, 1.25)).toBe(3.75);
    expect(roundToStep(0.74, 0.5)).toBe(0.5);
    expect(() => roundToStep(10, 0)).toThrow(RangeError);
  });

  it('formats numbers trimming trailing zeros', () => {
    expect(formatNumber(100)).toBe('100');
    expect(formatNumber(102.5)).toBe('102.5');
    expect(formatNumber(1.25)).toBe('1.25');
    expect(formatNumber(224.999999)).toBe('225');
    expect(formatNumber(-0.0001)).toBe('0');
    expect(formatNumber(82.456, 1)).toBe('82.5');
    // Regression: whole numbers with 0 decimals must keep their zeros (500 was shown as "5").
    expect(formatNumber(500, 0)).toBe('500');
    expect(formatNumber(1000, 0)).toBe('1000');
    expect(formatNumber(100, 1)).toBe('100');
    expect(formatNumber(0, 0)).toBe('0');
    expect(formatNumber(10.0, 2)).toBe('10');
    expect(displayWeight(500, 'kg', 0)).toBe('500');
  });

  it('groups thousands for large totals', () => {
    expect(formatLargeNumber(0)).toBe('0');
    expect(formatLargeNumber(999)).toBe('999');
    expect(formatLargeNumber(12345.6)).toBe('12,346');
    expect(formatLargeNumber(1234567)).toBe('1,234,567');
  });
});

describe('input parsing', () => {
  it('accepts dot and comma decimals', () => {
    expect(parseDecimalInput('82.5')).toEqual({ ok: true, value: 82.5 });
    expect(parseDecimalInput(' 82,5 ')).toEqual({ ok: true, value: 82.5 });
    expect(parseDecimalInput('100')).toEqual({ ok: true, value: 100 });
    expect(parseDecimalInput('.5')).toEqual({ ok: true, value: 0.5 });
    expect(parseDecimalInput('5.')).toEqual({ ok: true, value: 5 });
  });

  it.each(['', '  ', 'abc', '-5', '1e3', '1.2.3', '12a', 'NaN', 'Infinity', '1.2345'])(
    'rejects %p',
    (input) => {
      expect(parseDecimalInput(input).ok).toBe(false);
    },
  );

  it('parses weights into kg and enforces the maximum', () => {
    const lb = parseWeightInput('225', 'lb');
    expect(lb.ok && lb.value).toBeCloseTo(102.05828325, 8);
    expect(parseWeightInput('2000', 'kg').ok).toBe(true);
    expect(parseWeightInput('2000.5', 'kg').ok).toBe(false);
    expect(parseWeightInput('4500', 'lb').ok).toBe(false);
  });

  it('parses reps as whole numbers within bounds', () => {
    expect(parseRepsInput('8')).toEqual({ ok: true, value: 8 });
    expect(parseRepsInput('0')).toEqual({ ok: true, value: 0 });
    expect(parseRepsInput('8.5').ok).toBe(false);
    expect(parseRepsInput('-1').ok).toBe(false);
    expect(parseRepsInput('1001').ok).toBe(false);
    expect(parseRepsInput('').ok).toBe(false);
  });
});

describe('weight stepping', () => {
  it('provides sensible default increments', () => {
    expect(defaultIncrement('kg', 'barbell')).toBe(2.5);
    expect(defaultIncrement('kg', 'dumbbell')).toBe(2);
    expect(defaultIncrement('lb', 'barbell')).toBe(5);
  });

  it('steps in the display unit and stays clean', () => {
    const start = toKg(225, 'lb');
    const next = stepWeightKg(start, 5, 'lb');
    expect(displayWeight(next, 'lb')).toBe('230');
    expect(stepWeightKg(80, 2.5, 'kg')).toBe(82.5);
  });

  it('never goes below zero', () => {
    expect(stepWeightKg(1, -2.5, 'kg')).toBe(0);
  });

  it('repeated stepping does not accumulate drift', () => {
    let kg = toKg(45, 'lb');
    for (let i = 0; i < 100; i++) kg = stepWeightKg(kg, 5, 'lb');
    expect(displayWeight(kg, 'lb')).toBe('545');
  });
});

describe('formatVolume', () => {
  it('formats volume in the user unit with grouping', () => {
    expect(formatVolume(500, 'kg')).toBe('500');
    expect(formatVolume(12345.6, 'kg')).toBe('12,346');
    expect(formatVolume(1000, 'lb')).toBe('2,205');
  });
});
