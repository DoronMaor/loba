import { useState } from 'react';
import { TripTimePicker } from '../src/features/planning/trip-time-picker';
import { Dimensions } from 'react-native';
import { scaledWheelRow } from '../src/features/planning/wheel-geometry';
jest.mock('react-native-reanimated', () => require('./motion-mock'));
jest.mock('../src/features/planning/time-wheel', () => jest.requireActual('../src/features/planning/time-wheel.tsx'));
jest.mock('../src/features/planning/planning-sheet-controls', () =>
  jest.requireActual('../src/features/planning/planning-sheet-controls.ts'));
import { fireEvent, render, screen } from '@testing-library/react-native';
import { RouteHeader } from '../src/features/planning/route-header';

jest.mock('../src/features/planning/planning-sheet', () =>
  jest.requireActual('../src/features/planning/planning-sheet.tsx'));
jest.mock('expo-router', () => ({ useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]) }));
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/back-button', () => ({ BackButton: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));

const wheelRowHeight = scaledWheelRow(Dimensions.get('window').fontScale);

function Header({ edit, swap, changeTime }: { edit: jest.Mock; swap: jest.Mock; changeTime: jest.Mock }) {
  const [expanded, setExpanded] = useState(false);
  return <>
    <RouteHeader origin="Home" destination="Work" edit={edit} swap={swap}
      expanded={expanded} openTime={() => setExpanded(true)} />
    {expanded && <TripTimePicker close={() => setExpanded(false)} onChange={changeTime} />}
  </>;
}

test('the route header edits either endpoint, swaps, and closes after choosing a departure', async () => {
  const edit = jest.fn();
  const swap = jest.fn();
  const changeTime = jest.fn();
  await render(<Header edit={edit} swap={swap} changeTime={changeTime} />);
  await fireEvent.press(screen.getByLabelText('From: Home'));
  await fireEvent.press(screen.getByLabelText('To: Work'));
  expect(edit.mock.calls).toEqual([['origin'], ['destination']]);
  await fireEvent.press(screen.getByLabelText('Swap starting point and destination'));
  expect(swap).toHaveBeenCalledTimes(1);
  await fireEvent.press(screen.getByText('Leave now'));
  await fireEvent.press(screen.getByText('Arrive by'));
  await fireEvent.press(screen.getByText('Tomorrow'));
  await fireEvent.scroll(screen.getByLabelText('Hours'), { nativeEvent: { contentOffset: { y: (24 + 17) * wheelRowHeight } } });
  await fireEvent.scroll(screen.getByLabelText('Minutes'), { nativeEvent: { contentOffset: { y: (60 + 37) * wheelRowHeight } } });
  await fireEvent.press(screen.getByText('Apply'));
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  expect(changeTime).toHaveBeenCalledWith({ mode: 'arrive', at: tomorrow.setHours(17, 37, 0, 0) });
  expect(screen.queryByText('Trip time')).toBeNull();
});

test('time wheels wrap independently in both directions and Back leaves the schedule unchanged', async () => {
  const changeTime = jest.fn();
  await render(<Header edit={jest.fn()} swap={jest.fn()} changeTime={changeTime} />);
  await fireEvent.press(screen.getByText('Leave now'));
  const hours = () => screen.getByLabelText('Hours');
  const minutes = () => screen.getByLabelText('Minutes');
  const scroll = (wheel: typeof hours, row: number) =>
    fireEvent.scroll(wheel(), { nativeEvent: { contentOffset: { y: row * wheelRowHeight } } });
  for (const [wheel, count] of [[hours, 24], [minutes, 60]] as const) {
    for (const cycle of [2, 3, 4, 5, 4, 3]) {
      await scroll(wheel, cycle * count + 1);
      expect(wheel().props.accessibilityValue.now).toBe(1);
    }
    await scroll(wheel, count - 1);
    expect(wheel().props.accessibilityValue.now).toBe(count - 1);
    await scroll(wheel, count * 2);
    expect(wheel().props.accessibilityValue.now).toBe(0);
    await fireEvent(wheel(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(wheel().props.accessibilityValue.now).toBe(count - 1);
    await fireEvent(wheel(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(wheel().props.accessibilityValue.now).toBe(0);
  }
  expect(hours().props.accessibilityValue.now).toBe(0);
  expect(screen.queryByText('Cancel')).toBeNull();
  await fireEvent(screen.getByTestId('planning-sheet'), 'accessibilityEscape');
  expect(changeTime).not.toHaveBeenCalled();
  expect(screen.queryByText('Trip time')).toBeNull();
});

test('the shared sheet backdrop discards pending time changes', async () => {
  const changeTime = jest.fn();
  await render(<Header edit={jest.fn()} swap={jest.fn()} changeTime={changeTime} />);
  await fireEvent.press(screen.getByText('Leave now'));
  await fireEvent.press(screen.getByText('Tomorrow'));
  await fireEvent.press(screen.getByLabelText('Dismiss trip time'));
  expect(changeTime).not.toHaveBeenCalled();
  expect(screen.queryByText('Trip time')).toBeNull();
});
