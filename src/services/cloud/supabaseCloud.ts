/**
 * Cloud implementation on Supabase: email/password auth (PKCE links for confirmation and
 * password reset) and the sync RPCs from supabase/migrations.
 */
import {
  createClient,
  isAuthApiError,
  isAuthRetryableFetchError,
  type Session,
  type SupabaseClient,
} from '@supabase/supabase-js';

import type { PullPage, SyncRemote } from '@/sync/engine';
import type { WireRow } from '@/sync/tables';
import type { CloudConfig } from './config';
import { CloudError, type AuthApi, type Cloud, type CloudUser } from './types';

/** Async key/value storage for the auth session (the app keeps it in its SQLite database). */
export type SessionStorage = {
  getItem(key: string): Promise<string | null>;
  setItem(key: string, value: string): Promise<void>;
  removeItem(key: string): Promise<void>;
};

export type CloudLinks = {
  /** Where the email-confirmation link returns to (deep link into the app). */
  confirm: string;
  /** Where the password-reset link returns to. */
  resetPassword: string;
};

const FRIENDLY: Record<string, string> = {
  invalid_credentials: 'Wrong email or password.',
  email_not_confirmed: 'Confirm your email first: open the link we sent you, then sign in.',
  user_already_exists: 'An account with this email already exists. Sign in instead.',
  email_exists: 'An account with this email already exists. Sign in instead.',
  weak_password: 'Choose a stronger password (at least 8 characters).',
  same_password: 'The new password must be different from the old one.',
  email_address_invalid: 'That email address is not valid.',
  over_email_send_rate_limit: 'Too many emails sent. Wait a few minutes and try again.',
  over_request_rate_limit: 'Too many attempts. Wait a minute and try again.',
  signup_disabled: 'New sign-ups are turned off for this app.',
  otp_expired: 'This link has expired. Request a new one.',
  flow_state_not_found: 'This link has expired or was opened on another device. Request a new one.',
  flow_state_expired: 'This link has expired. Request a new one.',
  bad_code_verifier: 'Open the link on the same device where you requested it.',
  session_not_found: 'Your session has ended. Sign in again.',
};

/** Errors from Supabase's API gateway mean the app's configuration is wrong, not the user. */
function configurationError(message: string): CloudError | null {
  if (/invalid path specified in request url|no route matched/i.test(message)) {
    return new CloudError(
      'The app is pointed at the wrong Supabase address. EXPO_PUBLIC_SUPABASE_URL in .env must be the Project URL, like https://abcd.supabase.co (nothing after .co).',
      'config_url',
    );
  }
  if (/invalid api key|no api key found|invalid jwt/i.test(message)) {
    return new CloudError(
      'The Supabase key in .env is not valid. Copy the anon / publishable key from Project Settings → API into EXPO_PUBLIC_SUPABASE_ANON_KEY.',
      'config_key',
    );
  }
  return null;
}

export function toCloudError(error: unknown): CloudError {
  if (error instanceof CloudError) return error;
  const raw = (error as { message?: unknown } | null)?.message;
  const config = typeof raw === 'string' ? configurationError(raw) : null;
  if (config) return config;
  if (isAuthRetryableFetchError(error)) {
    return new CloudError("Can't reach the server. Check your connection.", 'network', true);
  }
  if (isAuthApiError(error)) {
    const code = error.code ?? 'auth';
    return new CloudError(FRIENDLY[code] ?? error.message, code, (error.status ?? 0) >= 500);
  }
  const e = error as { message?: string; code?: string } | null;
  const message = e?.message ?? String(error);
  if (/fetch|network|timeout|Failed to fetch|Network request failed/i.test(message)) {
    return new CloudError("Can't reach the server. Check your connection.", 'network', true);
  }
  if (e?.code === 'PGRST202' || /sync_push|sync_pull/.test(message)) {
    return new CloudError(
      'The server is missing the NyaStrength database setup (see DEVELOPMENT.md).',
      'server_setup',
    );
  }
  return new CloudError(message, e?.code ?? 'unknown', false);
}

const userOf = (session: Session | null): CloudUser | null =>
  session ? { id: session.user.id, email: session.user.email ?? null } : null;

export function createSupabaseAuth(client: SupabaseClient, links: CloudLinks): AuthApi {
  return {
    async currentUser() {
      const { data } = await client.auth.getSession();
      return userOf(data.session);
    },
    onChange(listener) {
      const { data } = client.auth.onAuthStateChange((_event, session) =>
        listener(userOf(session)),
      );
      return () => data.subscription.unsubscribe();
    },
    async signUp(email, password) {
      const { data, error } = await client.auth.signUp({
        email,
        password,
        options: { emailRedirectTo: links.confirm },
      });
      if (error) throw toCloudError(error);
      return { user: userOf(data.session), needsConfirmation: !data.session };
    },
    async signIn(email, password) {
      const { data, error } = await client.auth.signInWithPassword({ email, password });
      if (error) throw toCloudError(error);
      const user = userOf(data.session);
      if (!user) throw new CloudError('Sign-in did not return a session.', 'no_session');
      return user;
    },
    async signOut() {
      // Only this device; other devices stay signed in.
      const { error } = await client.auth.signOut({ scope: 'local' });
      if (error) throw toCloudError(error);
    },
    async sendPasswordReset(email) {
      const { error } = await client.auth.resetPasswordForEmail(email, {
        redirectTo: links.resetPassword,
      });
      if (error) throw toCloudError(error);
    },
    async exchangeCode(code) {
      const { data, error } = await client.auth.exchangeCodeForSession(code);
      if (error) throw toCloudError(error);
      const user = userOf(data.session);
      if (!user) throw new CloudError('The link did not sign you in.', 'no_session');
      return user;
    },
    async updatePassword(password) {
      const { error } = await client.auth.updateUser({ password });
      if (error) throw toCloudError(error);
    },
    async deleteAccount() {
      const { error } = await client.rpc('delete_my_account');
      if (error) throw toCloudError(error);
      await client.auth.signOut({ scope: 'local' }).catch(() => undefined);
    },
    setActive(active) {
      if (active) void client.auth.startAutoRefresh();
      else void client.auth.stopAutoRefresh();
    },
  };
}

type RpcClient = Pick<SupabaseClient, 'rpc'>;

export function createSupabaseRemote(client: RpcClient): SyncRemote {
  return {
    async push(changes: Record<string, WireRow[]>) {
      const { error } = await client.rpc('sync_push', { changes });
      if (error) throw toCloudError(error);
    },
    async pull(since: number, limit: number): Promise<PullPage> {
      const { data, error } = await client.rpc('sync_pull', { since, max_rows: limit });
      if (error) throw toCloudError(error);
      const page = data as {
        rows: { table: string; row: WireRow }[];
        cursor: number | string;
        has_more: boolean;
      };
      return {
        rows: page.rows ?? [],
        cursor: Number(page.cursor),
        hasMore: Boolean(page.has_more),
      };
    },
  };
}

export function createSupabaseCloud(
  config: CloudConfig,
  storage: SessionStorage,
  links: CloudLinks,
): Cloud {
  const client = createClient(config.url, config.anonKey, {
    auth: {
      storage,
      persistSession: true,
      autoRefreshToken: true,
      // Links are handled by the app's own routes (account/callback, account/reset-password).
      detectSessionInUrl: false,
      flowType: 'pkce',
    },
  });
  return { auth: createSupabaseAuth(client, links), remote: createSupabaseRemote(client) };
}
