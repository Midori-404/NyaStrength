import { syncSummary, validateEmail, validatePassword } from './format';

const NOW = Date.UTC(2026, 9, 31, 12);

describe('syncSummary', () => {
  it('describes each state', () => {
    expect(syncSummary({ status: 'idle', error: null }, 0, NOW - 120_000, NOW)).toMatchObject({
      label: 'Synced',
      detail: 'Last synced 2 minutes ago',
      tone: 'accent',
    });
    expect(syncSummary({ status: 'idle', error: null }, 3, NOW, NOW)).toMatchObject({
      label: 'Changes waiting',
      detail: '3 changes waiting to upload',
    });
    expect(syncSummary({ status: 'offline', error: null }, 1, null, NOW).detail).toBe(
      "1 change waiting to upload. They upload when you're back online.",
    );
    expect(syncSummary({ status: 'offline', error: null }, 0, null, NOW).detail).toBe(
      'Not synced yet',
    );
    expect(syncSummary({ status: 'error', error: 'Server down' }, 0, null, NOW)).toMatchObject({
      label: 'Sync failed',
      detail: 'Server down. Retrying automatically.',
      tone: 'danger',
    });
    expect(syncSummary({ status: 'syncing', error: null }, 0, null, NOW).label).toBe('Syncing…');
    expect(syncSummary({ status: 'off', error: null }, 0, null, NOW).label).toBe('Not syncing');
  });
});

describe('validation', () => {
  it('checks emails and passwords', () => {
    expect(validateEmail('')).toBe('Enter your email');
    expect(validateEmail('me@example')).toMatch(/doesn't look/);
    expect(validateEmail(' me@example.com ')).toBeNull();
    expect(validatePassword('short')).toBe('Use at least 8 characters');
    expect(validatePassword('long enough')).toBeNull();
    expect(validatePassword('x'.repeat(73))).toBe('Use at most 72 characters');
  });
});
