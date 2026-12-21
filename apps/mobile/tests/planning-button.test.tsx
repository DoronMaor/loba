jest.mock('react-native-reanimated', () => require('./motion-mock'));
import { fireEvent, render, screen } from '@testing-library/react-native';
import { processColor } from 'react-native';
import { PlanningButton } from '../src/features/planning/planning-ui';
import { colors } from '../src/theme';

test('a disabled route action is announced and cannot be pressed', async () => {
  const onPress = jest.fn();
  const { rerender } = await render(<PlanningButton label="Find routes" showNavigationMark disabled onPress={onPress} />);
  expect(screen.getByRole('button', { name: 'Find routes', disabled: true })).toHaveStyle({ backgroundColor: colors.surfaceMuted });
  expect(screen.getByText('Find routes')).toHaveStyle({ color: colors.inkMuted });
  expect(JSON.stringify(screen.getByRole('button', { name: 'Find routes' }).toJSON())).toContain(String(processColor(colors.inkMuted)));
  await fireEvent.press(screen.getByRole('button', { name: 'Find routes' }));
  expect(onPress).not.toHaveBeenCalled();

  await rerender(<PlanningButton label="Find routes" showNavigationMark onPress={onPress} />);
  expect(screen.getByRole('button', { name: 'Find routes' })).toHaveStyle({ backgroundColor: colors.darkElevated });
  expect(JSON.stringify(screen.getByRole('button', { name: 'Find routes' }).toJSON())).toContain(String(processColor(colors.brandGreen)));
  await fireEvent.press(screen.getByRole('button', { name: 'Find routes' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
