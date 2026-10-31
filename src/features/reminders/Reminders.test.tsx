/**
 * Reminder screens over the real database, with a recording notification scheduler.
 */
import { fireEvent, screen, waitFor } from '@testing-library/react-native';

import ReminderEditScreen from '@/app/reminders/[id]';
import RemindersScreen from '@/app/reminders/index';
import { createRecordingScheduler } from '../../../tests/helpers/recordingScheduler';
import { createTestServices, renderWithApp } from '../../../tests/helpers/renderWithApp';

const mockParams: { current: Record<string, string> } = { current: {} };
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), back: jest.fn(), replace: jest.fn(), canGoBack: () => true },
  useLocalSearchParams: () => mockParams.current,
}));
jest.setTimeout(60_000);
const mockRouter = (jest.requireMock('expo-router') as { router: { back: jest.Mock } }).router;

afterEach(() => {
  jest.clearAllMocks();
  mockParams.current = {};
});

describe('Workout reminders', () => {
  it('creates a reminder for chosen days and time', async () => {
    const rec = createRecordingScheduler();
    const t = await createTestServices({ reminderScheduler: rec.scheduler });
    mockParams.current = { id: 'new' };
    const r = await renderWithApp(<ReminderEditScreen />, t.services);
    // Default Mon/Wed/Fri at 18:00; make it Tue/Thu at 07:30.
    for (const d of ['Mon', 'Wed', 'Fri', 'Tue', 'Thu']) {
      await fireEvent.press(await screen.findByTestId(`reminder-day-${d}`));
    }
    for (let i = 0; i < 11; i++) await fireEvent.press(screen.getByLabelText('Decrease Hour'));
    for (let i = 0; i < 6; i++) await fireEvent.press(screen.getByLabelText('Increase Minute'));
    expect(screen.getByText('TIME · 07:30')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('reminder-save'));
    await waitFor(() => expect(mockRouter.back).toHaveBeenCalled());
    expect([...rec.scheduled.values()].map((n) => [n.weekday, n.hour, n.minute])).toEqual([
      [3, 7, 30],
      [5, 7, 30],
    ]);
    await r.cleanup();
  });

  it('refuses a reminder without days', async () => {
    const rec = createRecordingScheduler();
    const t = await createTestServices({ reminderScheduler: rec.scheduler });
    mockParams.current = { id: 'new' };
    const r = await renderWithApp(<ReminderEditScreen />, t.services);
    for (const d of ['Mon', 'Wed', 'Fri']) {
      await fireEvent.press(await screen.findByTestId(`reminder-day-${d}`));
    }
    await fireEvent.press(screen.getByTestId('reminder-save'));
    expect(await screen.findByText('Choose at least one day')).toBeTruthy();
    expect(rec.scheduled.size).toBe(0);
    await r.cleanup();
  });

  it('lists reminders and turns them off and on', async () => {
    const rec = createRecordingScheduler();
    const t = await createTestServices({ reminderScheduler: rec.scheduler });
    await t.services.reminders.save({
      weekdays: 0b0111110,
      hour: 6,
      minute: 45,
      templateId: null,
      enabled: true,
    });
    const r = await renderWithApp(<RemindersScreen />, t.services);
    expect(await screen.findByText('06:45 · Weekdays')).toBeTruthy();
    expect(rec.scheduled.size).toBe(5);
    await fireEvent(screen.getByTestId('reminder-switch-06:45'), 'valueChange', false);
    await waitFor(() => expect(rec.scheduled.size).toBe(0));
    expect(await screen.findByText(/Any workout · off/)).toBeTruthy();
    await fireEvent(screen.getByTestId('reminder-switch-06:45'), 'valueChange', true);
    await waitFor(() => expect(rec.scheduled.size).toBe(5));
    await r.cleanup();
  });

  it('says so when notifications are turned off', async () => {
    const rec = createRecordingScheduler({ allowed: false });
    const t = await createTestServices({ reminderScheduler: rec.scheduler });
    mockParams.current = { id: 'new' };
    const r = await renderWithApp(<ReminderEditScreen />, t.services);
    await fireEvent.press(await screen.findByTestId('reminder-save'));
    expect(await screen.findByText(/notifications are off for NyaStrength/)).toBeTruthy();
    expect(await t.services.repositories.reminders.list()).toHaveLength(1);
    await r.cleanup();
  });

  it('on the web, explains that reminders live in the phone app', async () => {
    const t = await createTestServices();
    const r = await renderWithApp(<RemindersScreen />, t.services);
    expect(await screen.findByText(/set them up in the iOS or Android app/)).toBeTruthy();
    await r.cleanup();
  });
});
