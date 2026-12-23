import { colors } from '../../src/theme/index';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { PrivateRideControl } from '../../src/features/planning/components/private-ride-control';

jest.mock('react-native-reanimated', () => ({
  View: require('react-native').View,
  useSharedValue: (value: number) => ({ value }),
  useAnimatedStyle: (style: () => object) => style(),
}));

test('the private ride slider is accessible only while expanded', async () => {
  const timing = { minutes: 15, onChange: jest.fn() };
  const control = (enabled: boolean) => (
    <PrivateRideControl direction="to" enabled={enabled} onToggle={jest.fn()} timing={timing} />
  );
  const { rerender } = await render(control(false));
  expect(screen.queryByLabelText('Time to reach transit')).toBeNull();
  for (const enabled of [true, false, true]) {
    await rerender(control(enabled));
    if (enabled) {
      expect(screen.getByLabelText('Time to reach transit')).toBeTruthy();
      expect(screen.getByText('15 min')).toBeVisible();
    } else {
      expect(screen.queryByLabelText('Time to reach transit')).toBeNull();
    }
  }
});

test.each(['to', 'from'] as const)('the %s switch expands from an icon-only circle into a selected pill', async direction => {
  const toggle = jest.fn();
  const renderSwitch = (enabled: boolean) => <PrivateRideControl direction={direction} enabled={enabled} onToggle={toggle} />;
  const view = await render(renderSwitch(false));
  const surface = 'private-ride-' + direction + '-surface';
  const control = () => screen.getByRole('switch', { name: 'Private ride ' + direction + ' transit' });
  expect(screen.getByTestId(surface)).toHaveStyle({ width: 28, height: 28, borderStyle: 'dashed' });
  expect(control()).toHaveStyle({ minWidth: 32, minHeight: 44 });
  expect(screen.queryByText('Private ride')).toBeNull();
  await fireEvent.press(control());
  expect(toggle).toHaveBeenCalledWith(true);
  await view.rerender(renderSwitch(true));
  expect(screen.getByText('Private ride')).toBeVisible();
  expect(screen.getByTestId(surface)).toHaveStyle({ backgroundColor: colors.dark, minHeight: 28 });
  expect(control()).toHaveProp('accessibilityState', expect.objectContaining({ checked: true }));
  await fireEvent.press(control());
  expect(toggle).toHaveBeenCalledWith(false);
});
