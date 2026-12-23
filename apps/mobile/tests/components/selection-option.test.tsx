import { fireEvent, render, screen } from '@testing-library/react-native';
import { useState } from 'react';
import { Text, View } from 'react-native';
import { withSpring } from 'react-native-reanimated';
import { SelectionOption } from '@/components/ui/selection-option';
import { colors } from '@/theme/index';

let mockReducedMotion: boolean | null;
jest.mock('@/animations/motion-preferences', () => ({ useReducedMotion: () => mockReducedMotion }));
jest.mock('react-native-reanimated', () => ({
  ...require('../helpers/motion-mock'),
  __esModule: true,
  useSharedValue: (value: number) => require('react').useRef({ value }).current,
  withSpring: jest.fn((value: number) => value),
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
