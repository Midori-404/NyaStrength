import { version } from 'uuid';

import { NYA_NAMESPACE, builtinIds, deterministicId, isUuid, newId } from './ids';

describe('newId (UUIDv7)', () => {
  it('produces valid, unique v7 UUIDs', () => {
    const ids = new Set(Array.from({ length: 5000 }, () => newId()));
    expect(ids.size).toBe(5000);
    for (const id of [...ids].slice(0, 50)) {
      expect(isUuid(id)).toBe(true);
      expect(version(id)).toBe(7);
    }
  });

  it('is time-ordered so ids created later sort later', () => {
    const first = newId();
    const later = Date.now() + 5;
    while (Date.now() < later) {
      /* wait for the millisecond timestamp to advance */
    }
    expect(newId() > first).toBe(true);
  });
});

describe('deterministic ids (UUIDv5)', () => {
  it('are stable across runs and devices', () => {
    expect(NYA_NAMESPACE).toBe('f197181c-9bd0-459f-b1d5-1465e14e827b');
    expect(builtinIds.exercise('barbell-bench-press')).toBe('291c9bd2-15a0-5ef6-9ea3-3659da247017');
    expect(deterministicId('x')).toBe(deterministicId('x'));
    expect(version(deterministicId('x'))).toBe(5);
  });

  it('namespaces different record kinds', () => {
    expect(builtinIds.exercise('a')).not.toBe(builtinIds.metricType('a'));
    expect(builtinIds.record('set-1', 'e1rm')).not.toBe(builtinIds.record('set-1', 'max_weight'));
  });
});
