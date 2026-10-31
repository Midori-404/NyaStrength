import { toKg } from '@/core/units/units';
import { formatPrevious, formatRecordValue, recordTitle, type RecordLike } from './format';

const r = (patch: Partial<RecordLike>): RecordLike => ({
  recordType: 'max_weight',
  loadType: 'weight_reps',
  value: 105,
  weightKg: 105,
  reps: 3,
  previousValue: 100,
  ...patch,
});

describe('record formatting', () => {
  it('formats each record type', () => {
    expect(formatRecordValue(r({}), 'kg')).toBe('105 kg × 3');
    expect(formatPrevious(r({}), 'kg')).toBe('previous 100 kg');
    expect(formatRecordValue(r({ recordType: 'e1rm', value: 120.333 }), 'kg')).toBe(
      'Est. 1RM 120.3 kg',
    );
    expect(
      formatRecordValue(r({ recordType: 'reps_at_weight', value: 10, weightKg: 80 }), 'kg'),
    ).toBe('10 reps at 80 kg');
    expect(
      formatRecordValue(
        r({ recordType: 'reps_at_weight', loadType: 'bodyweight_reps', value: 12, weightKg: 0 }),
        'kg',
      ),
    ).toBe('12 reps');
    expect(formatRecordValue(r({ recordType: 'session_volume', value: 4560 }), 'kg')).toBe(
      '4,560 kg volume',
    );
    expect(
      formatRecordValue(r({ loadType: 'weighted_bodyweight', value: 20, reps: 5 }), 'kg'),
    ).toBe('BW +20 kg × 5');
    expect(recordTitle({ recordType: 'e1rm' })).toBe('Estimated 1RM');
  });

  it('respects the unit and missing previous values', () => {
    expect(formatRecordValue(r({ value: toKg(225, 'lb'), reps: 5 }), 'lb')).toBe('225 lb × 5');
    expect(formatPrevious(r({ previousValue: null }), 'kg')).toBeNull();
  });
});
