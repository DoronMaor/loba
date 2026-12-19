import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { transitApi } from '../src/api/transit';
import { HomeMap } from '../src/features/home/home-map';
import { LineScreen } from '../src/features/transit/line-screen';
import { JourneyScreen } from '../src/features/transit/transit-screens';

jest.mock('expo-router', () => ({
  router: { push: jest.fn() },
  useLocalSearchParams: () => ({ id: '51', vehicle: '1032' }),
}));
jest.mock('../src/components/screen', () => ({ Screen: require('react-native').View }));
jest.mock('../src/features/home/home-map', () => ({ HomeMap: jest.fn(() => null) }));
jest.mock('../src/features/transit/transit-search-screen', () => ({ transportLabels: { bus: 'Bus' } }));
jest.mock('../src/animations/use-morph', () => ({ useMorph: () => ({}) }));
jest.mock('react-native-reanimated', () => ({ View: require('react-native').View }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => jest.clearAllMocks());

test('line times follow the stop, direction and service clock across midnight', () => {
  const now = new Date('2026-01-10T21:59:00Z');
  const times = (stop: string, reverse = false) => transitApi.getLinePassages('51', stop, reverse, now);
  expect(times('central').map((row) => row.expected)).toEqual(['00:02', '00:10', '00:20', '00:30']);
  expect(times('rothschild')[0].expected).toBe('00:04');
  expect(times('central', true).every((row) => row.status === 'Scheduled')).toBe(true);
  expect(times('central', true)[0].expected).toBe('00:06');
  expect(times('savidor-rail')).toEqual([]);
  expect(transitApi.getLinePassages('RE1', 'savidor-rail').every((row) => row.status === 'Scheduled')).toBe(true);
});

test('a stop expands in place and the menu opens departures for that stop', async () => {
  await render(<LineScreen />);
  await press(/^Central Station,/);
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getAllByText('Live')).toHaveLength(1);
  expect(screen.getAllByText('Scheduled')).toHaveLength(3);
  await press(/^Geha Junction,/);
  expect(screen.queryByLabelText('Options for Central Station')).toBeNull();
  await press('Options for Geha Junction');
  await press('Timetable');
  expect(screen.getByRole('button', { name: 'Geha Junction', selected: true })).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
});

test('reversing clears the preview and station details retain direction', async () => {
  await render(<LineScreen />);
  await press(/^Central Station,/);
  await press('Reverse direction');
  expect(screen.queryByText('Live')).toBeNull();
  await press(/^Central Station,/);
  expect(screen.getAllByText('Scheduled')).toHaveLength(4);
  await press('Options for Central Station');
  await press('Station details');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'central', opposite: '1' } });
});

test('vehicle timeline shares stop times and opens a line-filtered timetable on request', async () => {
  await render(<JourneyScreen />);
  await press('Geha Junction, Next');
  expect(router.push).not.toHaveBeenCalled();
  await press('Options for Geha Junction');
  await press('Timetable');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'geha', opposite: '0', timetable: '51' } });
});

test('line map uses the journey renderer and moves its pin with the expanded stop', async () => {
  await render(<LineScreen />);
  await fireEvent(screen.getByTestId('line-map'), 'layout', { nativeEvent: { layout: { width: 360, height: 156 } } });
  await press(/^Geha Junction,/);
  const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(map.stops?.find((stop) => stop.guidance?.icon === 'pin')?.id).toBe('geha');
  expect(map.route?.sources.itinerary.data.features[0].geometry.coordinates).toEqual(
    transitApi.getLine('51')!.stops.map((stop) => stop.coordinates),
  );
});
