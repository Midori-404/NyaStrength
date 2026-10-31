import { emptyTemplateSet } from '@/core/domain/routine';
import { createReminderService } from '@/features/reminders/reminderService';
import { builtinIds } from '@/lib/deterministicIds';
import { ValidationError } from '@/lib/errors';
import { createRecordingScheduler } from '../helpers/recordingScheduler';
import { createTestRepos } from '../helpers/testRepos';

const MWF = (1 << 1) | (1 << 3) | (1 << 5);

async function setup(allowed = true) {
  const t = await createTestRepos();
  const rec = createRecordingScheduler({ allowed });
  const service = createReminderService(t.repos, rec.scheduler);
  return { ...t, rec, service };
}

describe('workout reminders', () => {
  it('schedules one weekly notification per chosen day', async () => {
    const s = await setup();
    const { id, notificationsAllowed } = await s.service.save({
      weekdays: MWF,
      hour: 18,
      minute: 30,
      templateId: null,
      enabled: true,
    });
    expect(notificationsAllowed).toBe(true);
    expect([...s.rec.scheduled.values()]).toEqual([
      {
        weekday: 2,
        hour: 18,
        minute: 30,
        title: 'Time to train',
        body: 'Your scheduled workout starts now.',
      },
      {
        weekday: 4,
        hour: 18,
        minute: 30,
        title: 'Time to train',
        body: 'Your scheduled workout starts now.',
      },
      {
        weekday: 6,
        hour: 18,
        minute: 30,
        title: 'Time to train',
        body: 'Your scheduled workout starts now.',
      },
    ]);
    const saved = await s.repos.reminders.get(id);
    expect(saved.notificationIds).toEqual([...s.rec.scheduled.keys()]);
    expect(s.rec.prompts).toEqual([true]); // saving may ask for permission
  });

  it('editing replaces the notifications; turning off and deleting cancels them', async () => {
    const s = await setup();
    const templateId = await s.repos.routines.saveTemplate({
      name: 'Push A',
      programId: null,
      dayLabel: null,
      notes: null,
      exercises: [
        {
          exerciseId: builtinIds.exercise('barbell-bench-press'),
          supersetGroupId: null,
          restSeconds: null,
          instructions: null,
          sets: [emptyTemplateSet()],
        },
      ],
    });
    const { id } = await s.service.save({
      weekdays: MWF,
      hour: 7,
      minute: 0,
      templateId: null,
      enabled: true,
    });
    await s.service.save({ weekdays: 1 << 6, hour: 9, minute: 15, templateId, enabled: true }, id);
    expect([...s.rec.scheduled.values()]).toEqual([
      {
        weekday: 7,
        hour: 9,
        minute: 15,
        title: 'Time to train',
        body: 'Push A is on your plan today.',
      },
    ]);
    await s.service.setEnabled(id, false);
    expect(s.rec.scheduled.size).toBe(0);
    expect((await s.repos.reminders.get(id)).enabled).toBe(false);
    await s.service.setEnabled(id, true);
    expect(s.rec.scheduled.size).toBe(1);
    await s.service.remove(id);
    expect(s.rec.scheduled.size).toBe(0);
    expect(await s.repos.reminders.list()).toEqual([]);
  });

  it('keeps the reminder when notifications are not allowed, and reports it', async () => {
    const s = await setup(false);
    const result = await s.service.save({
      weekdays: MWF,
      hour: 7,
      minute: 0,
      templateId: null,
      enabled: true,
    });
    expect(result.notificationsAllowed).toBe(false);
    expect((await s.repos.reminders.get(result.id)).notificationIds).toEqual([]);
    // Allowed later (in Settings): the startup re-schedule picks it up without prompting.
    s.rec.setAllowed(true);
    await s.service.rescheduleAll();
    expect(s.rec.scheduled.size).toBe(3);
    expect(s.rec.prompts.at(-1)).toBe(false);
  });

  it('rescheduling never duplicates notifications', async () => {
    const s = await setup();
    await s.service.save({ weekdays: MWF, hour: 7, minute: 0, templateId: null, enabled: true });
    await s.service.rescheduleAll();
    await s.service.rescheduleAll();
    expect(s.rec.scheduled.size).toBe(3);
  });

  it('validates input', async () => {
    const s = await setup();
    await expect(
      s.service.save({ weekdays: 0, hour: 7, minute: 0, templateId: null, enabled: true }),
    ).rejects.toThrow(ValidationError);
    await expect(
      s.service.save({ weekdays: MWF, hour: 25, minute: 0, templateId: null, enabled: true }),
    ).rejects.toThrow(ValidationError);
    expect(s.rec.scheduled.size).toBe(0);
  });

  it('a deleted routine falls back to a generic message', async () => {
    const s = await setup();
    const templateId = await s.repos.routines.saveTemplate({
      name: 'Legs',
      programId: null,
      dayLabel: null,
      notes: null,
      exercises: [
        {
          exerciseId: builtinIds.exercise('barbell-back-squat'),
          supersetGroupId: null,
          restSeconds: null,
          instructions: null,
          sets: [emptyTemplateSet()],
        },
      ],
    });
    await s.service.save({ weekdays: MWF, hour: 7, minute: 0, templateId, enabled: true });
    await s.repos.routines.deleteTemplate(templateId);
    await s.service.rescheduleAll();
    expect([...s.rec.scheduled.values()][0]?.body).toBe('Your scheduled workout starts now.');
    expect((await s.repos.reminders.list())[0]?.templateName).toBeNull();
  });
});
