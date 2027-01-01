import { RouteDetailsScreen } from '../../src/features/planning/screens/route-details-screen';
import { focusManager } from '@tanstack/react-query';
import { act, fireEvent, render, screen } from '@testing-library/react-native';
import { listPreviewRoutes } from '../../src/services/planning/planning';
import { ResultsScreen } from '../../src/features/planning/screens/results-screen';

let mockTimePicker: { onChange(value?: {mode:'depart' | 'arrive'; at:number}): void; close():void };
let mockParams = { destinationId: 'home', originId: 'work', origin: 'Work' };
const mockList = jest.mocked(listPreviewRoutes);
const mockPush = jest.fn();
const mockBack = jest.fn();
let mockFocused = true;
let mockPicker: NonNullable<Parameters<typeof import('../../src/features/planning/screens/planning-screen').PlanningScreen>[0]>['picker'];

jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('expo-router', () => ({
  useLocalSearchParams: () => mockParams,
  useFocusEffect: (effect: () => void) => require('react').useEffect(() => mockFocused ? effect() : undefined, [effect, mockFocused]),
  router: { push: (url:unknown) => mockPush(url), back: () => mockBack(), canGoBack: () => true,
    setParams: (params: Partial<typeof mockParams>) => { mockParams = { ...mockParams, ...params }; },
  },
}));
jest.mock('react-native-safe-area-context', () => ({ useSafeAreaInsets: () => ({ top: 0, bottom: 0 }) }));
jest.mock('../../src/features/planning/screens/planning-screen', () => ({ PlanningScreen: ({picker}:any) => { mockPicker = picker; return require('react').createElement(require('react-native').Text,{onPress:picker.onBack}, 'Cancel '+picker.field); } }));
jest.mock('../../src/features/planning/components/trip-time-picker', () => ({ TripTimePicker: (props: typeof mockTimePicker) => { mockTimePicker = props; return null; } }));
jest.mock('../../src/features/planning/components/route-itinerary', () => ({ RouteItinerary: () => null }));
jest.mock('../../src/features/planning/components/start-ride-button', () => ({ StartRideButton: () => null }));
jest.mock('../../src/services/planning/planning', () => ({
  ...jest.requireActual('../../src/services/planning/planning'),
  listPreviewRoutes: jest.fn(),
}));

const loadPreview = jest.requireActual<typeof import('../../src/services/planning/planning')>('../../src/services/planning/planning').listPreviewRoutes;
const route = () => screen.getByRole('button', { name: /^Bus 51.*Light rail R1/ });

beforeEach(() => {
  mockParams = { destinationId: 'home', originId: 'work', origin: 'Work' };
  mockFocused = true; mockPush.mockReset(); mockBack.mockReset();
  mockList.mockReset();
  mockList.mockImplementation(loadPreview);
});

afterEach(() => jest.restoreAllMocks());

test('a comparison pushes only the exact quote; popping restores its same list, card and scroll host', async () => {
  // The exact quote is stable within a minute; crossing a real minute correctly refreshes it.
  jest.spyOn(Date, 'now').mockReturnValue(Date.UTC(2026, 11, 22, 12, 15));
  const view = await render(<><ResultsScreen/></>);
  const comparison = await screen.findByRole('button', { name: /^Bus 51.*Light rail R1/ });
  const scrollFor = (card: typeof comparison) => {
    let host: typeof card | null = card;
    while (host && !/ScrollView$/.test(host.type)) host = host.parent;
    return host;
  };
  const scroll = scrollFor(comparison);
  const cardStyle = comparison.props.style;
  expect(scroll).not.toBeNull();
  await fireEvent.press(comparison);
  await fireEvent.press(comparison);
  expect(mockPush).toHaveBeenCalledTimes(1);
  const { pathname, params } = mockPush.mock.calls[0][0];
  expect(pathname).toBe('/plan/details');
  expect(params).toEqual({ destinationId: 'home', routeId: expect.stringMatching(/^it-/) });
  expect(comparison.props.testID).toBe('route-'+params.routeId);
  const original = mockParams;
  mockParams = {...original, ...params}; mockFocused = false;
  await view.rerender(<><ResultsScreen/><RouteDetailsScreen/></>);
  expect(await screen.findByRole('button', {name:'View route map'})).toBeVisible();
  expect(screen.getAllByText('Simulated times')).toHaveLength(1); // Results only.
  await fireEvent.press(screen.getAllByRole('button', {name:'Back'}).at(-1)!);
  expect(mockBack).toHaveBeenCalledTimes(1);
  mockParams = original; mockFocused = true;
  await view.rerender(<><ResultsScreen/></>);
  expect(route()).toBe(comparison);
  expect(route().props.style).toEqual(cardStyle);
  expect(route().props.accessibilityState?.selected).toBeUndefined();
  expect(scrollFor(route())).toBe(scroll);
  expect(mockList).toHaveBeenCalledTimes(1);
});

test('endpoint editing is local and Cancel uncovers the same route card', async () => {
  await render(<ResultsScreen/>);
  const comparison = await screen.findByRole('button',{name:/^Bus 51.*Light rail R1/});
  await fireEvent.press(screen.getByRole('button',{name:/From:/}));
  expect(screen.queryByRole('button',{name:/^Bus 51.*Light rail R1/})).toBeNull();
  await fireEvent.press(screen.getByText('Cancel origin'));
  expect(route()).toBe(comparison);
  expect(mockPush).not.toHaveBeenCalled();
});

test('swapping exposes a loading state until the new route choices arrive', async () => {
  let finish!: (preview: Awaited<ReturnType<typeof listPreviewRoutes>>) => void;
  const next = new Promise<Awaited<ReturnType<typeof listPreviewRoutes>>>(resolve => { finish = resolve; });

  const view = await render(<ResultsScreen />);
  await screen.findByRole('button', { name: /^Bus 51.*Light rail R1/ });
  mockList.mockReturnValueOnce(next);
  await fireEvent.press(screen.getByRole('button', { name: 'Swap starting point and destination' }));
  await view.rerender(<ResultsScreen />);
  expect(screen.getByLabelText('Finding routes')).toBeVisible();
  expect(screen.queryByRole('button', { name: /^Bus 51.*Light rail R1/ })).toBeNull();

  const preview = await loadPreview(mockParams.destinationId, { origin: mockParams.origin });
  await act(async () => { finish(preview); });
  expect(screen.queryByLabelText('Finding routes')).toBeNull();
  expect(route()).toBeVisible();
});

test('route comparison distinguishes bus, train and light rail in the rider-facing results', async () => {
  await render(<ResultsScreen />);
  expect(await screen.findByRole('button', { name: /^Bus 51.*Light rail R1/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Bus 66.*Train RE1/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Bus 51.*No transfers/ })).toBeVisible();
  expect(screen.getByText('Simulated times')).toBeVisible();
});

test('selection cards show the API fare, distinguish zero from unavailable, and keep service badges', async () => {
  const preview = await loadPreview('home', { pickupMinutes: 0, dropoff: false });
  expect(preview.routes.map(route => route.fare?.basis)).toEqual(['sample', 'sample', 'sample']);
  preview.routes[0].fare = { currency: 'ILS', amountMinor: 1234, basis: 'estimate' };
  preview.routes[1].fare = null;
  preview.routes[2].fare = { currency: 'ILS', amountMinor: 0, basis: 'quoted' };
  mockList.mockResolvedValue(preview);
  await render(<ResultsScreen />);
  expect(await screen.findByRole('button', { name: /^Bus 51.*Light rail R1.*Est\. fare ₪12\.34/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Bus 66.*Train RE1.*Fare unavailable/ })).toBeVisible();
  expect(screen.getByRole('button', { name: /^Bus 51.*No transfers.*₪0/ })).toBeVisible();
  expect(screen.getByText('₪12.34')).toBeVisible();
  expect(screen.getByText('Est. fare')).toBeVisible();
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
    expect(screen.queryByRole('button', {name:/^Bus 51.*Light rail R1/})).toBeNull();
    expect(screen.getByText(/No routes can arrive/)).toBeVisible();
  });

  test('leave-now refreshes at a visible minute boundary, never behind a picker, itinerary or background', async () => {
    const view = await render(<ResultsScreen />);
    expect(mockList).toHaveBeenCalledTimes(1);
    await advance(60000);
    expect(mockList).toHaveBeenCalledTimes(2);
    await fireEvent.press(route());
    mockFocused = false; await view.rerender(<ResultsScreen/>);
    await advance(3*60000);
    expect(mockList).toHaveBeenCalledTimes(2);
    mockFocused = true; await view.rerender(<ResultsScreen/>);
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
  expect(await screen.findByRole('button', { name: /^Bus 51.*Light rail R1/ })).toBeVisible();
  expect(mockList.mock.calls[1]).toEqual(original);
  expect(screen.queryByText('Couldn’t load routes.')).toBeNull();
});

test.each([undefined, ['a','b']])('direct comparison without one destination offers recovery instead of waiting: %s',async value => {
  mockParams = { ...mockParams, destinationId: value as unknown as string };
  await render(<ResultsScreen/>);
  expect(screen.getByText('Choose a destination to find routes.')).toBeVisible();
  expect(screen.getByRole('button',{name:'Back'})).toBeVisible();
  expect(screen.queryByLabelText('Finding routes')).toBeNull();
  expect(mockList).not.toHaveBeenCalled();
});

test('planner-selected arrival time is passed to the typed quote on first focus',async()=>{
  const at=Date.now()+3600000;
  mockParams={...mockParams,timeMode:'arrive',timeAt:String(at)} as typeof mockParams;
  await render(<ResultsScreen/>);
  await screen.findByRole('button',{name:/^Bus 51.*Light rail R1/});
  expect(mockList).toHaveBeenCalledWith('home',expect.objectContaining({schedule:{mode:'arrive',at}}));
});

test('edit origin forwards the current fix to the quote, never through route parameters', async () => {
  const view = await render(<ResultsScreen/>);
  await screen.findByRole('button',{name:/^Bus 51.*Light rail R1/});
  await fireEvent.press(screen.getByRole('button',{name:/From:/}));
  expect(mockPicker?.otherEndpoint?.id).toBe('home');
  await act(() => mockPicker!.onChoose({id:'current-location',name:'Current location',detail:'',coordinates:[35.02,32.05]}));
  await view.rerender(<ResultsScreen/>);
  expect(mockList).toHaveBeenLastCalledWith('home',expect.objectContaining({originId:'current-location',originCoordinates:[35.02,32.05]}));
  expect(mockParams).toMatchObject({fixKey:expect.stringMatching(/^\d+$/)});
  expect(JSON.stringify(mockParams)).not.toMatch(/35.02|32.05/);
  // A second selection with no fix cannot borrow a prior (potentially revoked) one.
  await fireEvent.press(screen.getByRole('button',{name:/From:/}));
  await act(() => mockPicker!.onChoose({id:'current-location',name:'Current location',detail:''}));
  await view.rerender(<ResultsScreen/>);
  expect(mockList).toHaveBeenLastCalledWith('home',expect.objectContaining({originCoordinates:undefined}));
});
