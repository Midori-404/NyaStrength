/**
 * Keeps the operating system's scheduled notifications in step with the saved reminders.
 */
import type { ReminderInput } from '@/core/reminders/reminders';
import type { Repositories } from '@/data/repositories';
import type { ReminderView } from '@/data/repositories/remindersRepository';

export type ReminderContent = { title: string; body: string };

export type ReminderScheduler = {
  /** False where scheduled notifications don't exist (the web). */
  available: boolean;
  /**
   * Schedules one weekly notification per chosen day. Returns their ids, or null when the
   * user hasn't allowed notifications (askPermission=false never shows the system prompt).
   */
  schedule(
    reminder: Pick<ReminderInput, 'weekdays' | 'hour' | 'minute'>,
    content: ReminderContent,
    options: { askPermission: boolean },
  ): Promise<string[] | null>;
  cancel(ids: string[]): Promise<void>;
};

export const unavailableScheduler: ReminderScheduler = {
  available: false,
  schedule: async () => null,
  cancel: async () => undefined,
};

export function reminderContent(r: Pick<ReminderView, 'templateName'>): ReminderContent {
  return {
    title: 'Time to train',
    body: r.templateName
      ? `${r.templateName} is on your plan today.`
      : 'Your scheduled workout starts now.',
  };
}

export type SaveReminderResult = { id: string; notificationsAllowed: boolean };

export function createReminderService(repos: Repositories, scheduler: ReminderScheduler) {
  /** Replaces a reminder's OS notifications. Returns false if notifications aren't allowed. */
  async function apply(id: string, askPermission: boolean): Promise<boolean> {
    const r = await repos.reminders.get(id);
    if (r.notificationIds.length) await scheduler.cancel(r.notificationIds);
    if (!r.enabled || !scheduler.available) {
      await repos.reminders.setNotificationIds(id, []);
      return true;
    }
    const ids = await scheduler.schedule(r, reminderContent(r), { askPermission });
    await repos.reminders.setNotificationIds(id, ids ?? []);
    return ids !== null;
  }

  return {
    available: scheduler.available,

    async save(input: ReminderInput, id?: string): Promise<SaveReminderResult> {
      const saved = await repos.reminders.save(input, id);
      const notificationsAllowed = await apply(saved, true);
      return { id: saved, notificationsAllowed };
    },

    async setEnabled(id: string, enabled: boolean): Promise<SaveReminderResult> {
      const r = await repos.reminders.get(id);
      return this.save({ ...r, enabled }, id);
    },

    async remove(id: string): Promise<void> {
      const r = await repos.reminders.get(id);
      if (r.notificationIds.length) await scheduler.cancel(r.notificationIds);
      await repos.reminders.remove(id);
    },

    /**
     * Re-creates every enabled reminder's notifications (at startup, after a restore, after a
     * routine is renamed). Never shows the permission prompt.
     */
    async rescheduleAll(): Promise<void> {
      for (const r of await repos.reminders.list()) await apply(r.id, false);
    },
  };
}

export type ReminderService = ReturnType<typeof createReminderService>;
