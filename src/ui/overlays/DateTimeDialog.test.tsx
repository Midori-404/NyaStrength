/**
 * The date-and-time picker that replaced typed "YYYY-MM-DD HH:mm" entry.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OverlayHost } from './OverlayHost';
import { dialogs, useDialogStore } from './store';

const METRICS = {
  frame: { x: 0, y: 0, width: 390, height: 844 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};
const at = (d: number, h: number, m: number) => new Date(2026, 9, d, h, m).getTime();

afterEach(() => useDialogStore.setState({ current: null }));

async function open(options: Parameters<typeof dialogs.dateTime>[0]) {
  await render(
    <SafeAreaProvider initialMetrics={METRICS}>
      <OverlayHost />
    </SafeAreaProvider>,
  );
  let result: Promise<number | null> = Promise.resolve(null);
  await act(async () => {
    result = dialogs.dateTime(options);
  });
  return () => result;
}

describe('date and time picker', () => {
  it('picks a day on the calendar and a time with the steppers', async () => {
    const result = await open({ title: 'When?', initial: at(28, 18, 30), max: at(31, 12, 0) });
    expect(screen.getByTestId('datetime-value')).toHaveTextContent(
      'Wednesday 28 October 2026, 18:30',
    );
    await fireEvent.press(screen.getByTestId('day-2026-10-29'));
    await fireEvent.press(screen.getByLabelText('Increase Hour'));
    await fireEvent.press(screen.getByLabelText('Increase Minute'));
    expect(screen.getByTestId('datetime-value')).toHaveTextContent(
      'Thursday 29 October 2026, 19:35',
    );
    await fireEvent.press(screen.getByTestId('datetime-confirm'));
    await expect(result()).resolves.toBe(at(29, 19, 35));
  });

  it('never allows a time in the future', async () => {
    const result = await open({ title: 'When?', initial: at(31, 11, 0), max: at(31, 12, 0) });
    // Days after the limit can't be chosen.
    expect(screen.getByTestId('day-2026-11-01')).toBeDisabled();
    // Later today than allowed: explained, and Save is disabled.
    await fireEvent.press(screen.getByLabelText('Increase Hour'));
    await fireEvent.press(screen.getByLabelText('Increase Hour'));
    expect(screen.getByText('That time is in the future.')).toBeTruthy();
    expect(screen.getByTestId('datetime-confirm')).toBeDisabled();
    await fireEvent.press(screen.getByLabelText('Decrease Hour'));
    await fireEvent.press(screen.getByTestId('datetime-confirm'));
    await expect(result()).resolves.toBe(at(31, 12, 0));
  });

  it('cancelling resolves to null', async () => {
    const result = await open({ title: 'When?', initial: at(28, 18, 30) });
    await fireEvent.press(screen.getByLabelText('Close', { includeHiddenElements: true }));
    await expect(result()).resolves.toBeNull();
  });
});
