import { setLanguage } from '@/i18n/interface-locale';
import { RouteHeader } from '../../src/features/planning/components/route-header';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { TripTimePicker } from '../../src/features/planning/components/trip-time-picker';
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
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
  await fireEvent.press(screen.getByText(/^[A-Z][a-z]{2}, Tomorrow$/));
  await fireEvent.press(screen.getByTestId('Hours-17'));
  await fireEvent.press(screen.getByTestId('Minutes-37'));
  await fireEvent.press(screen.getByText('Apply'));
  const tomorrow = new Date();
  tomorrow.setDate(tomorrow.getDate() + 1);
  expect(changeTime).toHaveBeenCalledWith({ mode: 'arrive', at: tomorrow.setHours(17, 37, 0, 0) });
  expect(screen.queryByText('Trip time')).toBeNull();
});

test('time drums wrap independently in both directions and Back leaves the schedule unchanged', async () => {
  const changeTime = jest.fn();
  await render(<Header edit={jest.fn()} swap={jest.fn()} changeTime={changeTime} />);
  await fireEvent.press(screen.getByText('Leave now'));
  const hours = () => screen.getByLabelText('Hours');
  const minutes = () => screen.getByLabelText('Minutes');
  for (const [drum, prefix, count] of [
    [hours, 'Hours', 24],
    [minutes, 'Minutes', 60],
  ] as const) {
    await fireEvent.press(screen.getByTestId(`${prefix}-0`));
    await fireEvent(drum(), 'accessibilityAction', { nativeEvent: { actionName: 'decrement' } });
    expect(drum().props.accessibilityValue.now).toBe(count - 1);
    await fireEvent(drum(), 'accessibilityAction', { nativeEvent: { actionName: 'increment' } });
    expect(drum().props.accessibilityValue.now).toBe(0);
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
  await fireEvent.press(screen.getByText(/^[A-Z][a-z]{2}, Tomorrow$/));
  await fireEvent.press(screen.getByLabelText('Dismiss trip time'));
  expect(changeTime).not.toHaveBeenCalled();
  expect(screen.queryByText('Trip time')).toBeNull();
});

test.each(['he', 'en'] as const)('time picker shows short weekdays and preserves clock order in %s', async language => {
  setLanguage(language);
  const now = jest.spyOn(Date, 'now').mockReturnValue(new Date(2026, 11, 23, 12).getTime());
  try {
    const picker = await render(<TripTimePicker close={jest.fn()} onChange={jest.fn()} />);
    expect(screen.getByText(language === 'he' ? 'יום ד׳, היום' : 'Wed, Today')).toBeVisible();
    expect(screen.getAllByTestId(/-drum$/).map(node => node.props.testID)).toEqual(language === 'he'
      ? ['Hours-drum', 'Minutes-drum', 'Day-drum']
      : ['Day-drum', 'Hours-drum', 'Minutes-drum']);
    await picker.unmount();
  } finally {
    now.mockRestore();
    setLanguage('en');
  }
});
