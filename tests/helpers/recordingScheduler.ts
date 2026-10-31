import type { ReminderScheduler } from '@/features/reminders/reminderService';

/** Stands in for the OS notification scheduler and records what is scheduled. */
export function createRecordingScheduler(options: { allowed?: boolean } = {}) {
  let next = 0;
  const scheduled = new Map<
    string,
    { weekday: number; hour: number; minute: number; title: string; body: string }
  >();
  const prompts: boolean[] = [];
  let allowed = options.allowed ?? true;
  const scheduler: ReminderScheduler = {
    available: true,
    async schedule(r, content, { askPermission }) {
      prompts.push(askPermission);
      if (!allowed) return null;
      const ids: string[] = [];
      for (let d = 0; d < 7; d++) {
        if (!(r.weekdays & (1 << d))) continue;
        const id = `n${++next}`;
        scheduled.set(id, { weekday: d + 1, hour: r.hour, minute: r.minute, ...content });
        ids.push(id);
      }
      return ids;
    },
    async cancel(ids) {
      for (const id of ids) scheduled.delete(id);
    },
  };
  return {
    scheduler,
    scheduled,
    prompts,
    setAllowed(value: boolean) {
      allowed = value;
    },
  };
}
