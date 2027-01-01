import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { withSpring } from 'react-native-reanimated';
import { SelectionGroup, SelectionOption } from '@/components/ui/selection-option';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { colors } from '@/theme/index';

let mockReducedMotion: boolean | null;
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('react-native-reanimated', () => ({
  ...require('../helpers/motion-mock'),
  __esModule: true,
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  withSpring: jest.fn((value: number) => value),
}));

function Choices({ grouped = false }: { grouped?: boolean }) {
  const [selected, select] = useState('Stops');
  const options = ['Stops', 'Departures', 'Vehicles'].map((label) => (
    <SelectionOption key={label} optionKey={grouped ? label : undefined} accessibilityRole="tab" selected={selected === label}
      disabled={label === 'Vehicles'} style={{ borderRadius: 8 }} onPress={() => select(label)}>
      {(color) => <Text style={{ color }}>{label}</Text>}
    </SelectionOption>
  ));
  return grouped
    ? <SelectionGroup value={selected} accessibilityRole="tablist">{options}</SelectionGroup>
    : <View accessibilityRole="tablist">{options}</View>;
}

function inkLayers() {
  return screen.queryAllByTestId('selection-fill', { includeHiddenElements: true });
}

test('wrapped dates retain spoken labels and move one highlight between rows', async () => {
  function Dates() {
    const [day, setDay] = useState(0);
    return <SegmentedControl<number> role="button" wrap size="compact" value={day} onChange={setDay}
      options={[
        {value: 0, label: 'Today', detail: '1', accessibilityLabel: 'Monday, June 1'},
        {value: 1, label: 'Tue', detail: '2', accessibilityLabel: 'Tuesday, June 2'},
      ]} />;
  }
  await render(<Dates />);
  const today = screen.getByRole('button', {name: 'Monday, June 1', selected: true});
  const next = screen.getByRole('button', {name: 'Tuesday, June 2'});
  await fireEvent(today, 'layout', {nativeEvent: {layout: {x: 55, y: 3, width: 49, height: 44}}});
  await fireEvent(next, 'layout', {nativeEvent: {layout: {x: 3, y: 50, width: 101, height: 44}}});
  const [fill] = inkLayers();
  await fireEvent.press(next);
  expect(inkLayers()).toEqual([fill]);
  expect(fill).toHaveStyle({start: 3, top: 50, width: 101});
  expect(screen.getByRole('button', {name: 'Tuesday, June 2', selected: true})).toBeVisible();
});

beforeEach(() => {
  jest.clearAllMocks();
});

test('selecting an option paints one charcoal fill, a white label and one shared transition', async () => {
  mockReducedMotion = false;
  await render(<Choices />);
  expect(screen.getByRole('tab', { name: 'Stops', selected: true })).toBeTruthy();
  expect(inkLayers()).toHaveLength(1);
  expect(inkLayers()[0]).toHaveStyle({ backgroundColor: colors.dark });
  expect(screen.getByText('Stops')).toHaveStyle({ color: colors.white });
  expect(screen.getByText('Departures')).toHaveStyle({ color: colors.ink });
  expect(withSpring).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('tab', { name: 'Departures' }));
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(screen.getByText('Departures')).toHaveStyle({ color: colors.white });
  expect(screen.getByText('Stops')).toHaveStyle({ color: colors.ink });
  expect(inkLayers()).toHaveLength(1);
  expect(inkLayers()[0]).toHaveStyle({ backgroundColor: colors.dark });
  expect(withSpring).toHaveBeenCalledTimes(1);
  expect(withSpring).toHaveBeenCalledWith(1, expect.objectContaining({ damping: 24, stiffness: 280 }));

  await fireEvent.press(screen.getByRole('tab', { name: 'Vehicles', disabled: true }));
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(withSpring).toHaveBeenCalledTimes(1);
});

test.each([true, null])('reduced or unresolved motion (%s) keeps immediate visual and semantic selection', async (preference) => {
  mockReducedMotion = preference;
  await render(<Choices />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Departures' }));
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(screen.getByText('Departures')).toHaveStyle({ color: colors.white });
  expect(inkLayers()).toHaveLength(1);
  expect(inkLayers()[0]).toHaveStyle({ backgroundColor: colors.dark });
  expect(withSpring).not.toHaveBeenCalled();
});

test.each([false, true])('the group reuses one fill at the next measured position with reduce motion %s', async (preference) => {
  mockReducedMotion = preference;
  await render(<Choices grouped />);
  const stops = screen.getByRole('tab', { name: 'Stops' });
  const departures = screen.getByRole('tab', { name: 'Departures' });
  await fireEvent(stops, 'layout', { nativeEvent: { layout: { x: 130, y: 4, width: 72, height: 44 } } });
  await fireEvent(departures, 'layout', { nativeEvent: { layout: { x: 4, y: 4, width: 122, height: 44 } } });
  const [fill] = inkLayers();
  expect(fill).toHaveStyle({ start: 130, width: 72 });
  expect(Boolean(fill.props.layout)).toBe(!preference);

  await fireEvent.press(departures);
  expect(inkLayers()).toEqual([fill]);
  expect(fill).toHaveStyle({ start: 4, width: 122 });
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(withSpring).not.toHaveBeenCalled();
});
