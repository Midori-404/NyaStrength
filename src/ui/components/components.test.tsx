import { fireEvent, render, screen } from '@testing-library/react-native';

import { Button } from './Button';
import { SegmentedControl } from './SegmentedControl';

describe('Button', () => {
  it('calls onPress and exposes an accessible label', async () => {
    const onPress = jest.fn();
    await render(<Button label="Start workout" onPress={onPress} />);
    await fireEvent.press(screen.getByRole('button', { name: 'Start workout' }));
    expect(onPress).toHaveBeenCalledTimes(1);
  });

  it('does not fire while disabled or loading', async () => {
    const onPress = jest.fn();
    const { rerender } = await render(<Button label="Save" onPress={onPress} disabled />);
    await fireEvent.press(screen.getByRole('button'));
    await rerender(<Button label="Save" onPress={onPress} loading />);
    await fireEvent.press(screen.getByRole('button'));
    expect(onPress).not.toHaveBeenCalled();
  });
});

describe('SegmentedControl', () => {
  it('only reports changes for a different segment', async () => {
    const onChange = jest.fn();
    await render(
      <SegmentedControl
        accessibilityLabel="Unit"
        testID="seg"
        segments={[
          { value: 'kg', label: 'kg' },
          { value: 'lb', label: 'lb' },
        ]}
        value="kg"
        onChange={onChange}
      />,
    );
    await fireEvent.press(screen.getByTestId('seg-kg'));
    expect(onChange).not.toHaveBeenCalled();
    await fireEvent.press(screen.getByTestId('seg-lb'));
    expect(onChange).toHaveBeenCalledWith('lb');
  });
});
