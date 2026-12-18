import { fireEvent, render, screen } from '@testing-library/react-native';
import { PlanningButton } from '../src/features/planning/planning-ui';
import { colors } from '../src/theme';

test('a disabled route action is announced and cannot be pressed', async () => {
  const onPress = jest.fn();
  const { rerender } = await render(<PlanningButton label="Find routes" disabled onPress={onPress} />);
  expect(screen.getByRole('button', { name: 'Find routes', disabled: true })).toHaveStyle({ backgroundColor: colors.surfaceMuted });
  expect(screen.getByText('Find routes')).toHaveStyle({ color: colors.inkMuted });
  await fireEvent.press(screen.getByRole('button', { name: 'Find routes' }));
  expect(onPress).not.toHaveBeenCalled();

  await rerender(<PlanningButton label="Find routes" onPress={onPress} />);
  expect(screen.getByRole('button', { name: 'Find routes' })).toHaveStyle({ backgroundColor: colors.darkElevated });
  await fireEvent.press(screen.getByRole('button', { name: 'Find routes' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
