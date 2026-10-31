/**
 * In-memory test double for the cloud layer: email/password accounts, links, and a remote
 * that records uploads. (Real sync against Postgres is covered by tests/sync.)
 */
import { newId } from '@/lib/ids';
import { CloudError, type Cloud, type CloudUser } from '@/services/cloud/types';
import type { PullPage } from '@/sync/engine';
import type { WireRow } from '@/sync/tables';

export function createFakeCloud(options: { requireConfirmation?: boolean } = {}) {
  const accounts = new Map<
    string,
    { id: string; email: string; password: string; confirmed: boolean }
  >();
  const codes = new Map<string, string>(); // code → email
  let current: CloudUser | null = null;
  const listeners = new Set<(u: CloudUser | null) => void>();
  const setCurrent = (u: CloudUser | null) => {
    current = u;
    for (const l of listeners) l(u);
  };
  const state = {
    pushes: [] as Record<string, WireRow[]>[],
    pulls: 0,
    failNext: [] as Error[],
    resetEmails: [] as string[],
    active: true,
    deleted: [] as string[],
  };

  const cloud: Cloud = {
    auth: {
      currentUser: async () => current,
      onChange(listener) {
        listeners.add(listener);
        return () => listeners.delete(listener);
      },
      async signUp(email, password) {
        if (accounts.has(email))
          throw new CloudError(
            'An account with this email already exists. Sign in instead.',
            'user_already_exists',
          );
        const account = { id: newId(), email, password, confirmed: !options.requireConfirmation };
        accounts.set(email, account);
        if (options.requireConfirmation) {
          codes.set(`confirm-${email}`, email);
          return { user: null, needsConfirmation: true };
        }
        setCurrent({ id: account.id, email });
        return { user: current, needsConfirmation: false };
      },
      async signIn(email, password) {
        const a = accounts.get(email);
        if (!a || a.password !== password)
          throw new CloudError('Wrong email or password.', 'invalid_credentials');
        if (!a.confirmed) throw new CloudError('Confirm your email first.', 'email_not_confirmed');
        setCurrent({ id: a.id, email });
        return current!;
      },
      async signOut() {
        setCurrent(null);
      },
      async sendPasswordReset(email) {
        state.resetEmails.push(email);
        if (accounts.has(email)) codes.set(`reset-${email}`, email);
      },
      async exchangeCode(code) {
        const email = codes.get(code);
        if (!email)
          throw new CloudError('This link has expired. Request a new one.', 'otp_expired');
        codes.delete(code);
        const a = accounts.get(email)!;
        a.confirmed = true;
        setCurrent({ id: a.id, email });
        return current!;
      },
      async updatePassword(password) {
        if (!current)
          throw new CloudError('Your session has ended. Sign in again.', 'session_not_found');
        accounts.get(current.email!)!.password = password;
      },
      async deleteAccount() {
        if (!current) throw new CloudError('Not signed in', 'session_not_found');
        state.deleted.push(current.id);
        accounts.delete(current.email!);
        setCurrent(null);
      },
      setActive(active) {
        state.active = active;
      },
    },
    remote: {
      async push(changes) {
        const failure = state.failNext.shift();
        if (failure) throw failure;
        state.pushes.push(changes);
      },
      async pull(since): Promise<PullPage> {
        state.pulls += 1;
        return { rows: [], cursor: since, hasMore: false };
      },
    },
  };

  return {
    cloud,
    state,
    /** Creates a confirmed account without signing in. */
    addAccount(email: string, password: string) {
      const account = { id: newId(), email, password, confirmed: true };
      accounts.set(email, account);
      return account.id;
    },
    /** Simulates a session expiring / being revoked elsewhere. */
    expireSession: () => setCurrent(null),
  };
}
