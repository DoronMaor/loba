import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { withTiming } from 'react-native-reanimated';
import { SelectionOption } from '@/components/ui/selection-option';
import { colors } from '@/theme/index';

let mockReducedMotion: boolean | null;
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('react-native-reanimated', () => ({
  ...require('../helpers/motion-mock'),
  __esModule: true,
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  withTiming: jest.fn((value: number) => value),
}));

function Choices() {
  const [selected, select] = useState('Stops');
  return (
    <View accessibilityRole="tablist">
      {['Stops', 'Departures', 'Vehicles'].map((label) => (
        <SelectionOption key={label} accessibilityRole="tab" selected={selected === label}
          disabled={label === 'Vehicles'} style={{ borderRadius: 8 }} onPress={() => select(label)}>
          {(color) => <Text style={{ color }}>{label}</Text>}
        </SelectionOption>
      ))}
    </View>
  );
}

function inkLayers() {
  return screen.queryAllByTestId('selection-fill');
}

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
  expect(withTiming).not.toHaveBeenCalled();

  await fireEvent.press(screen.getByRole('tab', { name: 'Departures' }));
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(screen.getByText('Departures')).toHaveStyle({ color: colors.white });
  expect(screen.getByText('Stops')).toHaveStyle({ color: colors.ink });
  expect(inkLayers()).toHaveLength(1);
  expect(inkLayers()[0]).toHaveStyle({ backgroundColor: colors.dark });
  expect(withTiming).toHaveBeenCalledTimes(1);
  expect(withTiming).toHaveBeenCalledWith(1, expect.objectContaining({ duration: 150 }));

  await fireEvent.press(screen.getByRole('tab', { name: 'Vehicles', disabled: true }));
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(withTiming).toHaveBeenCalledTimes(1);
});

test.each([true, null])('reduced or unresolved motion (%s) keeps immediate visual and semantic selection', async (preference) => {
  mockReducedMotion = preference;
  await render(<Choices />);
  await fireEvent.press(screen.getByRole('tab', { name: 'Departures' }));
  expect(screen.getByRole('tab', { name: 'Departures', selected: true })).toBeTruthy();
  expect(screen.getByText('Departures')).toHaveStyle({ color: colors.white });
  expect(inkLayers()).toHaveLength(1);
  expect(inkLayers()[0]).toHaveStyle({ backgroundColor: colors.dark });
  expect(withTiming).not.toHaveBeenCalled();
});
