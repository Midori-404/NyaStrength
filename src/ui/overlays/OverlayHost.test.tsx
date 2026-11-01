/**
 * App dialogs are drawn inside the app's own window (not a native Modal window), so on
 * Android the keyboard is reported and the dialog can move above it.
 */
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { SafeAreaProvider } from 'react-native-safe-area-context';

import { OverlayHost } from './OverlayHost';
import { dialogs, useDialogStore } from './store';

const METRICS = {
  frame: { x: 0, y: 0, width: 360, height: 800 },
  insets: { top: 0, left: 0, right: 0, bottom: 0 },
};

afterEach(() => useDialogStore.setState({ current: null }));

type Node = { type: string; children?: (Node | string)[] | null };
function hostTypes(node: unknown, out: string[] = []): string[] {
  if (Array.isArray(node)) node.forEach((n) => hostTypes(n, out));
  else if (node && typeof node === 'object') {
    out.push((node as Node).type);
    hostTypes((node as Node).children ?? [], out);
  }
  return out;
}

describe('OverlayHost dialogs', () => {
  it('shows a text prompt without a native modal window and returns what was typed', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <OverlayHost />
      </SafeAreaProvider>,
    );
    let result: Promise<string | null> = Promise.resolve(null);
    await act(async () => {
      result = dialogs.prompt({ title: 'Add workout note', confirmLabel: 'Save' });
    });
    expect(screen.getByText('Add workout note')).toBeTruthy();
    const types = hostTypes(screen.toJSON());
    expect(types).toContain('TextInput');
    expect(types.filter((t) => /Modal/.test(t))).toEqual([]);
    await fireEvent.changeText(screen.getByTestId('prompt-input'), 'Pagod ako ya');
    await fireEvent.press(screen.getByTestId('prompt-confirm'));
    await expect(result).resolves.toBe('Pagod ako ya');
    expect(screen.queryByText('Add workout note')).toBeNull();
  });

  it('confirm dialogs resolve false when dismissed with the backdrop', async () => {
    await render(
      <SafeAreaProvider initialMetrics={METRICS}>
        <OverlayHost />
      </SafeAreaProvider>,
    );
    let result: Promise<boolean> = Promise.resolve(true);
    await act(async () => {
      result = dialogs.confirm({ title: 'Finish this workout?', confirmLabel: 'Finish' });
    });
    // The backdrop is hidden from screen readers by the modal dialog, but still tappable.
    await fireEvent.press(screen.getByLabelText('Close', { includeHiddenElements: true }));
    await expect(result).resolves.toBe(false);
  });
});
