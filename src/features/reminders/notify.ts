import { toast } from '@/ui';
import type { SaveReminderResult } from './reminderService';

/** Tells the user when a reminder was saved but can't notify them. */
export function reportScheduling(result: SaveReminderResult, enabled: boolean) {
  if (enabled && !result.notificationsAllowed) {
    toast.show('Saved, but notifications are off for NyaStrength. Turn them on in Settings.');
  }
}
