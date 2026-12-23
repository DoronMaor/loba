import { RouteHeader } from '../../src/features/planning/components/route-header';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { TripTimePicker } from '../../src/features/planning/components/trip-time-picker';
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('@quidone/react-native-wheel-picker', () => (props: any) =>
  require('react').createElement(require('react-native').View, props));
jest.mock('../../src/features/planning/components/planning-sheet', () => ({
  PlanningSheet: ({ children, onDismiss, dismissLabel }: any) => {
    const RN = require('react-native'), R = require('react');
    return R.createElement(RN.View, { testID: 'planning-sheet', onAccessibilityEscape: onDismiss },
      R.createElement(RN.Pressable, { accessibilityLabel: dismissLabel, onPress: onDismiss }),
      children({ dismiss: onDismiss, setExpanded: () => {}, backAction: { current: null }, nativeSheet: true }));
  },
}));
jest.mock('../../src/features/planning/lib/planning-sheet-controls', () => ({
  SheetScroll: require('react-native').ScrollView, SheetInput: require('react-native').TextInput,
}));
jest.mock('expo-router', () => ({ useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]) }));
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => true }));
jest.mock('@/components/ui/back-button', () => ({ BackButton: () => null }));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));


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
  await fireEvent(screen.getByTestId('Hours-picker', {includeHiddenElements:true}), 'valueChanged', {item:{value:17}});
  await fireEvent(screen.getByTestId('Minutes-picker', {includeHiddenElements:true}), 'valueChanged', {item:{value:37}});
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
  for (const [wheel, count] of [[hours, 24], [minutes, 60]] as const) {
    const select = (value: number) => fireEvent(screen.getByTestId(wheel().props.accessibilityLabel + '-picker', {includeHiddenElements:true}),
      'valueChanged', {item:{value}});
    await select(-1);
    expect(wheel().props.accessibilityValue.now).toBe(count - 1);
    await select(count);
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
