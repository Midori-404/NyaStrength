import { formatDistanceStrict } from 'date-fns';

import type { AccountState } from './cloudController';

export type SyncSummary = {
  label: string;
  detail: string | null;
  tone: 'accent' | 'secondary' | 'danger';
  icon:
    | 'cloud-done-outline'
    | 'sync-outline'
    | 'cloud-offline-outline'
    | 'alert-circle-outline'
    | 'cloud-upload-outline';
};

/** One-line sync status for the badge and the account card. */
export function syncSummary(
  state: Pick<AccountState, 'status' | 'error'>,
  pending: number,
  lastSyncAt: number | null,
  now: number,
): SyncSummary {
  const waiting =
    pending > 0 ? `${pending} change${pending === 1 ? '' : 's'} waiting to upload` : null;
  const ago = lastSyncAt
    ? `Last synced ${formatDistanceStrict(lastSyncAt, now, { addSuffix: true })}`
    : 'Not synced yet';
  switch (state.status) {
    case 'syncing':
      return { label: 'Syncing…', detail: ago, tone: 'secondary', icon: 'sync-outline' };
    case 'offline':
      return {
        label: 'Offline',
        detail: waiting ? `${waiting}. They upload when you're back online.` : ago,
        tone: 'secondary',
        icon: 'cloud-offline-outline',
      };
    case 'error':
      return {
        label: 'Sync failed',
        detail: `${state.error ?? 'Unknown error'}. Retrying automatically.`,
        tone: 'danger',
        icon: 'alert-circle-outline',
      };
    case 'idle':
      return pending > 0
        ? {
            label: 'Changes waiting',
            detail: waiting,
            tone: 'secondary',
            icon: 'cloud-upload-outline',
          }
        : { label: 'Synced', detail: ago, tone: 'accent', icon: 'cloud-done-outline' };
    default:
      return {
        label: 'Not syncing',
        detail: null,
        tone: 'secondary',
        icon: 'cloud-offline-outline',
      };
  }
}

/** Basic email shape check (the server has the final say). */
export function validateEmail(email: string): string | null {
  const v = email.trim();
  if (!v) return 'Enter your email';
  if (!/^[^\s@]+@[^\s@]+\.[^\s@]+$/.test(v)) return "That doesn't look like an email address";
  return null;
}

export const MIN_PASSWORD = 8;

export function validatePassword(password: string): string | null {
  if (password.length < MIN_PASSWORD) return `Use at least ${MIN_PASSWORD} characters`;
  if (password.length > 72) return 'Use at most 72 characters';
  return null;
}
