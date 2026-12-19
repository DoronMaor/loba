import { fireEvent, render, screen } from '@testing-library/react-native';
import { RouteHeader } from '../src/features/planning/route-header';

jest.mock('@/components/back-button', () => ({ BackButton: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

test('the route header edits either endpoint, swaps, and closes after choosing a departure', async () => {
  const edit = jest.fn();
  const swap = jest.fn();
  const changeTime = jest.fn();
  await render(<RouteHeader origin="Home" destination="Work"
    edit={edit} swap={swap} changeTime={changeTime} />);
  await fireEvent.press(screen.getByLabelText('From: Home'));
  await fireEvent.press(screen.getByLabelText('To: Work'));
  expect(edit.mock.calls).toEqual([['origin'], ['destination']]);
  await fireEvent.press(screen.getByLabelText('Swap starting point and destination'));
  expect(swap).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Leave now'));
  await fireEvent.press(screen.getByText('Arrive by'));
  await fireEvent.press(screen.getByText('Tomorrow'));
  await fireEvent.changeText(screen.getByLabelText('Hours'), '17');
  await fireEvent.changeText(screen.getByLabelText('Minutes'), '37');
  await fireEvent.press(screen.getByText('Apply'));
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  expect(changeTime).toHaveBeenCalledWith({ mode: 'arrive', at: tomorrow.setHours(17, 37, 0, 0) });
  expect(screen.queryByText('Trip time')).toBeNull();
});
