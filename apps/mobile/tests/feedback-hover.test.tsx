import { fireEvent, render, screen } from '@testing-library/react-native';
import { FeedbackPressable } from '../src/components/feedback-pressable';

test('the custom style callback reports hover and press independently', async () => {
  const seen = jest.fn((_state: Readonly<{pressed:boolean; hovered:boolean}>) => ({}));
  await render(<FeedbackPressable testID="target" style={seen} />);
  const target = screen.getByTestId('target');
  await fireEvent(target, 'hoverIn', {});
  expect(seen).toHaveBeenLastCalledWith({pressed:false, hovered:true});
  await fireEvent(target, 'pressIn', {});
  expect(seen).toHaveBeenLastCalledWith({pressed:true, hovered:true});
  await fireEvent(target, 'pressOut', {});
  await fireEvent(target, 'hoverOut', {});
  expect(seen).toHaveBeenLastCalledWith({pressed:false, hovered:false});
});
