import { fireEvent, render, screen } from '@testing-library/react-native';
import { PlanningButton } from '../src/features/planning/planning-ui';

test('a disabled route action is announced and cannot be pressed', async () => {
  const onPress = jest.fn();
  const { rerender } = await render(<PlanningButton label="Find routes" disabled onPress={onPress} />);
  expect(screen.getByRole('button', { name: 'Find routes', disabled: true })).toBeTruthy();
  await fireEvent.press(screen.getByRole('button', { name: 'Find routes' }));
  expect(onPress).not.toHaveBeenCalled();

  await rerender(<PlanningButton label="Find routes" onPress={onPress} />);
  await fireEvent.press(screen.getByRole('button', { name: 'Find routes' }));
  expect(onPress).toHaveBeenCalledTimes(1);
});
