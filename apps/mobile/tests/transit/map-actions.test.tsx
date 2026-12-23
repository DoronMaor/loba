jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
import { fireEvent, render, screen } from '@testing-library/react-native';
import { ExpandMapButton, FavoriteMapButton } from '../../src/features/transit/components/map-actions';

test('map controls announce the current state and forward taps', async () => {
  const onPress = jest.fn();
  const view = (active: boolean) => <>
    <FavoriteMapButton kind="stop" favorite={active} onPress={onPress} />
    <ExpandMapButton expanded={active} onPress={onPress} />
  </>;
  const { rerender } = await render(view(false));
  await fireEvent.press(screen.getByRole('button', { name: 'Favorite stop', selected: false }));
  await fireEvent.press(screen.getByRole('button', { name: 'Expand map', expanded: false }));
  expect(onPress).toHaveBeenCalledTimes(2);
  await rerender(view(true));
  expect(screen.getByRole('button', { name: 'Remove favorite stop', selected: true })).toBeTruthy();
  expect(screen.getByRole('button', { name: 'Collapse map', expanded: true })).toBeTruthy();
});
