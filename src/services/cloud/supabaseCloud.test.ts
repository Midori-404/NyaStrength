import { AuthApiError, AuthRetryableFetchError } from '@supabase/supabase-js';

import { normalizeSupabaseUrl, readCloudConfig } from './config';
import { createSupabaseRemote, toCloudError } from './supabaseCloud';
import { CloudError } from './types';

describe('readCloudConfig', () => {
  it('needs both a URL and a key', () => {
    expect(readCloudConfig({})).toBeNull();
    expect(readCloudConfig({ EXPO_PUBLIC_SUPABASE_URL: 'https://x.supabase.co' })).toBeNull();
    expect(
      readCloudConfig({
        EXPO_PUBLIC_SUPABASE_URL: 'not a url',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: 'k',
      }),
    ).toBeNull();
    expect(
      readCloudConfig({
        EXPO_PUBLIC_SUPABASE_URL: ' https://abc.supabase.co/ ',
        EXPO_PUBLIC_SUPABASE_ANON_KEY: ' key ',
      }),
    ).toEqual({ url: 'https://abc.supabase.co', anonKey: 'key' });
  });
});

describe('normalizeSupabaseUrl', () => {
  it.each([
    ['https://abcd.supabase.co', 'https://abcd.supabase.co'],
    ['https://abcd.supabase.co/', 'https://abcd.supabase.co'],
    // The pasted API URL (what caused "Invalid path specified in request URL").
    ['https://abcd.supabase.co/rest/v1/', 'https://abcd.supabase.co'],
    ['https://abcd.supabase.co/auth/v1', 'https://abcd.supabase.co'],
    ['  "https://abcd.supabase.co"  ', 'https://abcd.supabase.co'],
    [
      'https://supabase.com/dashboard/project/abcdefgh/settings/api',
      'https://abcdefgh.supabase.co',
    ],
    ['http://127.0.0.1:54321/', 'http://127.0.0.1:54321'],
  ])('%s → %s', (input, expected) => {
    expect(normalizeSupabaseUrl(input)).toBe(expected);
  });

  it('rejects things that are not URLs', () => {
    expect(normalizeSupabaseUrl('abcd.supabase.co')).toBeNull();
    expect(normalizeSupabaseUrl('')).toBeNull();
  });
});

describe('toCloudError', () => {
  it('explains a wrong Supabase address or key in .env', () => {
    const path = toCloudError(
      new AuthApiError('Invalid path specified in request URL', 404, undefined),
    );
    expect(path.code).toBe('config_url');
    expect(path.message).toMatch(/EXPO_PUBLIC_SUPABASE_URL/);
    expect(toCloudError({ message: 'no Route matched with those values' }).code).toBe('config_url');
    expect(toCloudError(new AuthApiError('Invalid API key', 401, undefined)).code).toBe(
      'config_key',
    );
  });

  it('turns auth errors into friendly messages', () => {
    const wrong = toCloudError(
      new AuthApiError('Invalid login credentials', 400, 'invalid_credentials'),
    );
    expect(wrong).toMatchObject({
      message: 'Wrong email or password.',
      code: 'invalid_credentials',
      retryable: false,
    });
    const unconfirmed = toCloudError(
      new AuthApiError('Email not confirmed', 400, 'email_not_confirmed'),
    );
    expect(unconfirmed.message).toMatch(/Confirm your email/);
    const unknown = toCloudError(new AuthApiError('Something new', 500, undefined));
    expect(unknown).toMatchObject({ message: 'Something new', retryable: true });
  });

  it('recognises network failures', () => {
    expect(toCloudError(new AuthRetryableFetchError('Failed to fetch', 0))).toMatchObject({
      code: 'network',
      retryable: true,
    });
    expect(toCloudError({ message: 'TypeError: Network request failed' }).code).toBe('network');
  });

  it('explains a server without the NyaStrength migration', () => {
    const e = toCloudError({
      code: 'PGRST202',
      message: 'Could not find the function public.sync_push',
    });
    expect(e.code).toBe('server_setup');
  });

  it('passes CloudErrors through', () => {
    const e = new CloudError('x', 'y');
    expect(toCloudError(e)).toBe(e);
  });
});

describe('Supabase sync remote', () => {
  it('calls the RPCs with the expected arguments and maps the page', async () => {
    const calls: [string, unknown][] = [];
    const client = {
      rpc: jest.fn(async (fn: string, args: unknown) => {
        calls.push([fn, args]);
        if (fn === 'sync_pull') {
          return {
            data: {
              rows: [{ table: 'workout_sets', row: { id: '1' } }],
              cursor: '42',
              has_more: true,
            },
            error: null,
          };
        }
        return { data: { received: 1, applied: 1 }, error: null };
      }),
    };
    const remote = createSupabaseRemote(client as never);
    await remote.push({ workout_sets: [{ id: '1' }] });
    const page = await remote.pull(7, 500);
    expect(calls).toEqual([
      ['sync_push', { changes: { workout_sets: [{ id: '1' }] } }],
      ['sync_pull', { since: 7, max_rows: 500 }],
    ]);
    expect(page).toEqual({
      rows: [{ table: 'workout_sets', row: { id: '1' } }],
      cursor: 42,
      hasMore: true,
    });
  });

  it('throws friendly errors', async () => {
    const client = { rpc: async () => ({ data: null, error: { message: 'Failed to fetch' } }) };
    await expect(createSupabaseRemote(client as never).push({})).rejects.toMatchObject({
      code: 'network',
    });
  });
});
