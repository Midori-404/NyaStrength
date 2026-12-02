/**
 * In-app Stop / Snooze for an alarm that rings while the app is open.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { DEFAULT_ALARM_SETTINGS } from '@/core/alarm/alarmSettings';
import { REST_ALARM_ID, createAlarmService } from '@/services/alarm';
import { createFakeAlarm } from '../../../tests/helpers/fakeAlarm';
import { AlarmRingingBanner } from './AlarmRingingBanner';

const metrics = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 47, left: 0, right: 0, bottom: 34 },
};

async function setup() {
  let now = 1_000_000;
  const fake = createFakeAlarm({ now: () => now });
  const alarm = createAlarmService(fake.native);
  await render(
    <SafeAreaProvider initialMetrics={metrics}>
      <AlarmRingingBanner alarm={alarm} />
    </SafeAreaProvider>,
  );
  const scheduleRest = (at: number) =>
    alarm.schedule(
      { id: REST_ALARM_ID, at, title: 'Rest is over', body: '', snoozeSeconds: 30 },
      DEFAULT_ALARM_SETTINGS,
    );
  return { fake, alarm, scheduleRest, advance: (ms: number) => (now += ms) };
}

describe('alarm ringing banner', () => {
  it('appears when the rest alarm rings; Stop silences it', async () => {
    const s = await setup();
    expect(screen.queryByTestId('alarm-ringing')).toBeNull();
    await s.scheduleRest(1_060_000);
    await act(async () => s.fake.fire(REST_ALARM_ID));
    expect(screen.getByText('Rest is over')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alarm-ringing-stop'));
    expect(s.fake.native.stopRingingAsync).toHaveBeenCalled();
    expect(screen.queryByTestId('alarm-ringing')).toBeNull();
    expect(s.alarm.ringingId()).toBeNull();
  });

  it('Snooze gives 30 s more rest', async () => {
    const s = await setup();
    await s.scheduleRest(1_060_000);
    await act(async () => s.fake.fire(REST_ALARM_ID));
    expect(screen.getByText('+30 s rest')).toBeTruthy();
    await fireEvent.press(screen.getByTestId('alarm-ringing-snooze'));
    expect(screen.queryByTestId('alarm-ringing')).toBeNull();
    await expect(s.alarm.scheduledAt(REST_ALARM_ID)).resolves.toEqual({
      at: 1_030_000,
      snoozed: true,
    });
  });

  it('disappears when the alarm is stopped elsewhere (lock screen, notification)', async () => {
    const s = await setup();
    await s.scheduleRest(1_060_000);
    await act(async () => s.fake.fire(REST_ALARM_ID));
    expect(screen.getByTestId('alarm-ringing')).toBeTruthy();
    await act(async () => s.alarm.stop());
    expect(screen.queryByTestId('alarm-ringing')).toBeNull();
  });

  it('renders nothing without the native alarm', async () => {
    await render(
      <SafeAreaProvider initialMetrics={metrics}>
        <AlarmRingingBanner alarm={createAlarmService(null)} />
      </SafeAreaProvider>,
    );
    expect(screen.queryByTestId('alarm-ringing')).toBeNull();
  });

  it('a reminder alarm shows its title and snooze length', async () => {
    const s = await setup();
    await s.alarm.schedule(
      { id: 'reminder-1', at: 1_000_500, title: 'Time to train', body: '', snoozeSeconds: 600 },
      DEFAULT_ALARM_SETTINGS,
    );
    await act(async () => s.fake.fire('reminder-1'));
    expect(screen.getByText('Time to train')).toBeTruthy();
    expect(screen.getByText('Snooze 10 min')).toBeTruthy();
  });
});
