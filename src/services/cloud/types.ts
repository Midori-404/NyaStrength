import type { SyncRemote } from '@/sync/engine';

export type CloudUser = { id: string; email: string | null };

/** Account operations. Implemented with Supabase Auth; a test double in UI tests. */
export type AuthApi = {
  /** The signed-in user from the stored session, if any. */
  currentUser(): Promise<CloudUser | null>;
  /** Called when the user signs in or out (including session expiry). */
  onChange(listener: (user: CloudUser | null) => void): () => void;
  /** needsConfirmation: the project requires email confirmation before the first sign-in. */
  signUp(
    email: string,
    password: string,
  ): Promise<{ user: CloudUser | null; needsConfirmation: boolean }>;
  signIn(email: string, password: string): Promise<CloudUser>;
  signOut(): Promise<void>;
  sendPasswordReset(email: string): Promise<void>;
  /** Completes a link from an email (confirmation or password reset). */
  exchangeCode(code: string): Promise<CloudUser>;
  updatePassword(password: string): Promise<void>;
  /** Permanently deletes the account and all of its cloud data. */
  deleteAccount(): Promise<void>;
  /** Pause token refresh while the app is in the background. */
  setActive(active: boolean): void;
};

export type Cloud = { auth: AuthApi; remote: SyncRemote };

/** Friendly, user-facing error raised by the cloud layer. */
export class CloudError extends Error {
  constructor(
    message: string,
    readonly code: string = 'unknown',
    readonly retryable = false,
  ) {
    super(message);
    this.name = 'CloudError';
  }
}
