/**
 * Workout reminders (device-only: notifications are scheduled per device, so reminders are
 * not synced). notification_ids holds the OS notifications currently scheduled for each.
 */
import { asc, eq } from 'drizzle-orm';

import { reminderInputSchema, type ReminderInput } from '@/core/reminders/reminders';
import { reminders, workoutTemplates } from '@/db/schema';
import { NotFoundError, fromZodIssues } from '@/lib/errors';
import { newId } from '@/lib/ids';
import type { RepositoryContext } from './context';

export type ReminderView = ReminderInput & {
  id: string;
  /** Name of the routine, or null when none is chosen (or it was deleted). */
  templateName: string | null;
  notificationIds: string[];
};

export function createRemindersRepository(ctx: RepositoryContext) {
  const emit = () => ctx.bus.emit(['reminders']);
  const api = {
    list(): Promise<ReminderView[]> {
      return ctx.gate.read(async (db) => {
        const rows = await db
          .select({
            id: reminders.id,
            weekdays: reminders.weekdays,
            hour: reminders.hour,
            minute: reminders.minute,
            templateId: reminders.templateId,
            enabled: reminders.enabled,
            notificationIds: reminders.notificationIds,
            templateName: workoutTemplates.name,
            templateDeletedAt: workoutTemplates.deletedAt,
          })
          .from(reminders)
          .leftJoin(workoutTemplates, eq(workoutTemplates.id, reminders.templateId))
          .orderBy(asc(reminders.hour), asc(reminders.minute), asc(reminders.createdAt))
          .all();
        return rows.map(({ templateDeletedAt, templateName, ...r }) => ({
          ...r,
          templateName: templateDeletedAt ? null : templateName,
        }));
      });
    },

    async get(id: string): Promise<ReminderView> {
      const found = (await api.list()).find((r) => r.id === id);
      if (!found) throw new NotFoundError('Reminder', id);
      return found;
    },

    /** Creates (no id) or updates a reminder. Returns its id. */
    async save(input: ReminderInput, id?: string): Promise<string> {
      const parsed = reminderInputSchema.safeParse(input);
      if (!parsed.success) throw fromZodIssues(parsed.error.issues);
      const now = ctx.now();
      const target = id ?? newId();
      await ctx.gate.write(async (tx) => {
        if (id) {
          const existing = await tx.select().from(reminders).where(eq(reminders.id, id)).get();
          if (!existing) throw new NotFoundError('Reminder', id);
          await tx
            .update(reminders)
            .set({ ...parsed.data, updatedAt: now })
            .where(eq(reminders.id, id))
            .run();
        } else {
          await tx
            .insert(reminders)
            .values({
              id: target,
              kind: 'scheduled_workout',
              ...parsed.data,
              notificationIds: [],
              createdAt: now,
              updatedAt: now,
            })
            .run();
        }
      });
      emit();
      return target;
    },

    async setNotificationIds(id: string, ids: string[]): Promise<void> {
      await ctx.gate.write((tx) =>
        tx
          .update(reminders)
          .set({ notificationIds: ids, updatedAt: ctx.now() })
          .where(eq(reminders.id, id))
          .run(),
      );
      emit();
    },

    async remove(id: string): Promise<void> {
      await ctx.gate.write((tx) => tx.delete(reminders).where(eq(reminders.id, id)).run());
      emit();
    },
  };
  return api;
}

export type RemindersRepository = ReturnType<typeof createRemindersRepository>;
