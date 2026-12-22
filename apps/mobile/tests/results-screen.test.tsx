import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { listPreviewRoutes } from '../src/api/planning';
import { ResultsScreen } from '../src/features/planning/results-screen';

let mockTimePicker: { onChange(value?: {mode:'depart' | 'arrive'; at:number}): void; close():void };
let mockParams = { destinationId: 'home', originId: 'work', origin: 'Work' };
const mockList = jest.mocked(listPreviewRoutes);

jest.mock('react-native-reanimated', () => require('./motion-mock'));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => require('react').useEffect(effect, [effect]),
  router: {
    setParams: (params: Partial<typeof mockParams>) => { mockParams = { ...mockParams, ...params }; },
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../src/features/planning/planning-screen', () => ({ PlanningScreen: () => null }));
jest.mock('../src/features/planning/trip-time-picker', () => ({ TripTimePicker: (props: typeof mockTimePicker) => { mockTimePicker = props; return null; } }));
jest.mock('../src/features/planning/route-itinerary', () => ({ RouteItinerary: () => null }));
jest.mock('../src/features/planning/start-ride-button', () => ({ StartRideButton: () => null }));
jest.mock('../src/api/planning', () => ({
  ...jest.requireActual('../src/api/planning'),
  listPreviewRoutes: jest.fn(),
}));

const loadPreview = jest.requireActual<typeof import('../src/api/planning')>('../src/api/planning').listPreviewRoutes;
const route = () => screen.getByRole('button', { name: /^Recommended/ });

beforeEach(() => {
  mockParams = { destinationId: 'home', originId: 'work', origin: 'Work' };
  mockList.mockReset();
  mockList.mockImplementation(loadPreview);
});

test('opening an itinerary keeps the comparison scroll view mounted for Back', async () => {
  await render(<ResultsScreen />);
  await screen.findByRole('button', { name: /^Recommended/ });
  const comparison = route();
  await fireEvent.press(route());
  expect(screen.queryByRole('button', { name: /^Recommended/ })).toBeNull();
  await fireEvent.press(screen.getByRole('button', { name: 'Back' }));
  expect(route()).toBeVisible();
  expect(route()).toBe(comparison);
});

test('swapping exposes a loading state until the new route choices arrive', async () => {
  let finish!: (preview: Awaited<ReturnType<typeof listPreviewRoutes>>) => void;
  const next = new Promise<Awaited<ReturnType<typeof listPreviewRoutes>>>(resolve => { finish = resolve; });

  const view = await render(<ResultsScreen />);
  await screen.findByRole('button', { name: /^Recommended/ });
  mockList.mockReturnValueOnce(next);
  await fireEvent.press(screen.getByRole('button', { name: 'Swap starting point and destination' }));
  await view.rerender(<ResultsScreen />);
  expect(screen.getByLabelText('Finding routes')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Recommended/ })).toBeNull();

  const preview = await loadPreview(mockParams.destinationId, { origin: mockParams.origin });
  await act(async () => { finish(preview); });
  expect(screen.queryByLabelText('Finding routes')).toBeNull();
  expect(route()).toBeVisible();
});

test('route comparison distinguishes bus, train and light rail in the rider-facing results', async () => {
  await render(<ResultsScreen />);
  expect(await screen.findByRole('button', { name: /^Recommended.*Bus 51.*Light rail R1/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Fastest.*Bus 66.*Train RE1/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Direct.*Bus 51.*No transfers/ })).toBeVisible();
  expect(screen.getByText('Sample routes · Simulated times')).toBeVisible();
});

test('selection cards show the API fare, distinguish zero from unavailable, and keep service badges', async () => {
  const preview = await loadPreview('home', { pickupMinutes: 0, dropoff: false });
  expect(preview.routes.map(route => route.fare?.basis)).toEqual(['sample', 'sample', 'sample']);
  preview.routes[0].fare = { currency: 'ILS', amountMinor: 1234, basis: 'estimate' };
  preview.routes[1].fare = null;
  preview.routes[2].fare = { currency: 'ILS', amountMinor: 0, basis: 'quoted' };
  mockList.mockResolvedValue(preview);
  await render(<ResultsScreen />);
  expect(await screen.findByRole('button', { name: /^Recommended.*Light rail R1.*Est\. fare ₪12\.34/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Fastest.*Train RE1.*Fare unavailable/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Direct.*₪0/ })).toBeVisible();
  expect(screen.getByText('Est. fare ₪12.34')).toBeVisible();
});


describe('route quote freshness', () => {
  beforeEach(() => { jest.useFakeTimers(); jest.setSystemTime(new Date(2030, 1, 1, 10, 0)); focusManager.setFocused(true); });
  afterEach(() => { focusManager.setFocused(undefined); jest.useRealTimers(); });
  const advance = (ms: number) => act(async () => { jest.advanceTimersByTime(ms); });

  test.each(['arrive','depart'] as const)('fixed %s time stays one API quote after ten visible minutes', async mode => {
    await render(<ResultsScreen />);
    await fireEvent.press(screen.getByRole('button', {name:/Leave now/}));
    await act(async () => { mockTimePicker.close(); mockTimePicker.onChange({mode, at:Date.now() + 120*60000}); });
    const calls = mockList.mock.calls.length;
    expect(mockList.mock.calls.filter(([,req]) => req.schedule?.at === Date.now()+120*60000)).toHaveLength(1);
    await advance(10 * 60000);
    expect(mockList).toHaveBeenCalledTimes(calls);
  });

  test('arrive-by drops expired departures locally without issuing another quote', async () => {
    await render(<ResultsScreen />);
    const at = Date.now() + 50 * 60000;
    await fireEvent.press(screen.getByRole('button', {name:/Leave now/}));
    await act(async () => { mockTimePicker.close(); mockTimePicker.onChange({mode: 'arrive', at}); });
    expect(route()).toBeVisible();
    const count = mockList.mock.calls.length;
    await advance(51 * 60000);
    expect(mockList).toHaveBeenCalledTimes(count);
    expect(screen.queryByRole('button', {name:/^Recommended/})).toBeNull();
    expect(screen.getByText(/No routes can arrive/)).toBeVisible();
  });

  test('leave-now refreshes at a visible minute boundary, never behind a picker, itinerary or background', async () => {
    await render(<ResultsScreen />);
    expect(mockList).toHaveBeenCalledTimes(1);
    await advance(60000);
    expect(mockList).toHaveBeenCalledTimes(2);
    await fireEvent.press(route());
    await advance(3*60000);
    expect(mockList).toHaveBeenCalledTimes(2);
    expect(screen.getByRole('button', {name: 'Back'})).toBeVisible();
    await fireEvent.press(screen.getByRole('button', {name: 'Back'}));
    expect(mockList).toHaveBeenCalledTimes(3);
    await act(async () => { focusManager.setFocused(false); });
    await advance(10*60000);
    expect(mockList).toHaveBeenCalledTimes(3);
    await act(async () => { focusManager.setFocused(true); });
    expect(mockList).toHaveBeenCalledTimes(4);
    await fireEvent.press(screen.getByRole('button', {name:/Leave now/}));
    await advance(10*60000);
    expect(mockList).toHaveBeenCalledTimes(4);
  });
});

test('a failed quote offers retry with identical input, unlike an empty result', async () => {
  mockList.mockRejectedValueOnce(new Error('offline'));
  await render(<ResultsScreen />);
  expect(await screen.findByText('Couldn’t load routes.')).toBeVisible();
  const original = mockList.mock.calls[0];
  await fireEvent.press(screen.getByRole('button', { name: 'Retry' }));
  expect(await screen.findByRole('button', { name: /^Recommended/ })).toBeVisible();
  expect(mockList.mock.calls[1]).toEqual(original);
  expect(screen.queryByText('Couldn’t load routes.')).toBeNull();
});
