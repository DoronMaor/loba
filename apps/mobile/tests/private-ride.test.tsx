import { render, screen } from '@testing-library/react-native';
import { PrivateRideControl } from '../src/features/planning/private-ride-control';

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
  expect(screen.queryByRole('adjustable')).toBeNull();
  for (const enabled of [true, false, true]) {
    await rerender(control(enabled));
    if (enabled) {
      expect(screen.getByRole('adjustable')).toHaveProp('tabIndex', 0);
      expect(screen.getByText('15 min')).toBeVisible();
    } else {
      expect(screen.queryByRole('adjustable')).toBeNull();
    }
  }
});
