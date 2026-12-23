import { fireEvent, render, screen } from '@testing-library/react-native';
import { FeedbackPressable } from '../../src/components/ui/feedback-pressable';

test('the custom style callback reports hover and press independently', async () => {
  const seen = jest.fn((_state: Readonly<{pressed:boolean; hovered:boolean}>) => ({}));
  const view = await render(<FeedbackPressable testID="target" style={seen} />);
  const target = screen.getByTestId('target');
  await fireEvent(target, 'hoverIn', {});
  expect(seen).toHaveBeenLastCalledWith({pressed:false, hovered:true});
  await view.rerender(<FeedbackPressable testID="target" style={seen} testOnly_pressed />);
  expect(seen).toHaveBeenLastCalledWith({pressed:true, hovered:true});
  await view.rerender(<FeedbackPressable testID="target" style={seen} />);
  await fireEvent(target, 'hoverOut', {});
  expect(seen).toHaveBeenLastCalledWith({pressed:false, hovered:false});
});
