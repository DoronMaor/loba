import { AppState } from 'react-native';
import { getLastKnownPositionAsync } from 'expo-location';
import { loadTestCatalog } from '../helpers/transit-catalog';
import { setLanguage } from '@/i18n/interface-locale';
import { stationOccurrence, stopIndexById } from '../../src/features/transit/lib/stop-index';
import { planningClient } from '../../src/services/planning/planning';
import { transitReader } from '../../src/services/transit/transit-reader';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ScreenProvider } from '../helpers/screen-provider';
import { backendClient } from '@/services/api/backend-client';
import { transitApi } from '../../src/services/transit/transit';
import { HomeMap } from '../../src/features/home/components/home-map';
import { LineScreen } from '../../src/features/transit/screens/line-screen';
import { StationScreen } from '../../src/features/transit/screens/station-screen';
import { TransitDetailFlow } from '../../src/features/transit/screens/transit-detail-flow';

beforeAll(loadTestCatalog);

let mockParams: { id: string; stationId?: string; stationSequence?: string; source?: string; direction?: string; vehicle?: string; routeId?: string;legId?:string; departure?:string };

// Native layout is unavailable in Jest. Mount the full pattern so assertions
// can inspect stops before and after the initially highlighted segment.
const mockScrollToIndex = jest.fn();
jest.mock('expo-location', () => ({
  getForegroundPermissionsAsync: jest.fn(async () => ({granted: true})),
  getLastKnownPositionAsync: jest.fn(async () => null),
}));
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: import('react-native').FlatListProps<unknown>) => {
    const { FlatList } = require('react-native');
    const {ref, ...rest} = props as typeof props & {ref: React.Ref<unknown>};
    require('react').useImperativeHandle(ref, () => ({scrollToIndex: mockScrollToIndex}));
    return <FlatList {...rest} initialScrollIndex={0} initialNumToRender={props.data?.length ?? 0}
      getItemLayout={(_: unknown, index: number) => ({length: 64, offset: index * 64, index})} />;
  },
}));
jest.mock('expo-router', () => ({
  router: { push: jest.fn(), canGoBack: jest.fn(), back: jest.fn(), replace: jest.fn() },
  useLocalSearchParams: () => mockParams,
  useIsFocused: () => true,
  useFocusEffect: (fn: () => void) => require('react').useEffect(fn, [fn]),
}));
jest.mock('../../src/components/ui/screen', () => ({ Screen: require('react-native').View }));
jest.mock('../../src/features/home/components/home-map', () => ({ HomeMap: jest.fn(() => null) }));
jest.mock('../../src/features/transit/screens/transit-search-screen', () => ({ transportLabels: { bus: 'Bus' } }));
jest.mock('../../src/animations/use-morph', () => ({ useMorph: () => ({}) }));
jest.mock('react-native-gesture-handler', () => {
  const attached = new WeakSet<object>();
  return {
    GestureDetector: ({ children, gesture }: { children: React.ReactNode; gesture: object }) => {
      require('react').useEffect(() => {
        if (attached.has(gesture)) throw new Error('Gesture attached to more than one detector');
        attached.add(gesture);
        return () => { attached.delete(gesture); };
      }, [gesture]);
      return children;
    },
    usePanGesture: jest.fn((config: unknown) => config),
  };
});
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: Function, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

const press = (name: string | RegExp) => fireEvent.press(screen.getByRole('button', { name }));

beforeEach(() => {
  jest.clearAllMocks();
  mockParams = { id: '51' };
});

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

test('a stop expands in place and links directly to that station', async () => {
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await screen.findByRole("button", { name: /^Central Station,/ });
  await press(/^Central Station,/);
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getAllByText('Estimated')).toHaveLength(1);
  expect(screen.getAllByText('Scheduled')).toHaveLength(3);
  await press(/^Geha Junction,/);
  await press('Station details');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'geha', opposite: '0' } });
});

test('reversing clears the preview and station details retain direction', async () => {
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await screen.findByRole("button", { name: /^Central Station,/ });
  await press(/^Central Station,/);
  await press('Reverse direction');
  await screen.findByRole('button', {name: /^Central Station,/});
  expect(screen.queryByText('Estimated')).toBeNull();
  await press(/^Central Station,/);
  expect(screen.getAllByText('Scheduled')).toHaveLength(4);
  await press('Station details');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'central', opposite: '1' } });
});

test('opening a station keeps the sheet expanded and Back restores the selected line stop', async () => {
  await render(<TransitDetailFlow initial={{kind: 'line', params: {id: '51'}}} />, {wrapper: ScreenProvider});
  await screen.findByRole('button', {name: /^Central Station,/});
  await press('Expand stops');
  await press(/^Geha Junction,/);
  await press('Station details');
  expect(await screen.findByRole('header', {name: 'Geha Junction'})).toBeVisible();
  expect(screen.getByRole('button', {name: 'Restore split view'})).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
  await press('Back');
  expect(screen.getByRole('button', {name: /^Geha Junction,/, expanded: true})).toBeVisible();
  expect(screen.getByRole('button', {name: 'Restore split view'})).toBeVisible();
  expect(router.back).not.toHaveBeenCalled();
});

test('vehicle details follow the marker projection as the map moves', async () => {
  mockParams = { id: '51' };
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await screen.findByRole('button', { name: /^Central Station,/ });
  await fireEvent(screen.getByTestId('line-map'), 'layout', { nativeEvent: { layout: { width: 360, height: 380 } } });
  const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(map.stops?.find(stop => stop.id === 'vehicle:1032')).toMatchObject({ busLine: '51', selectable: true });
  await act(() => map.onSelectStop?.('vehicle:1032'));
  const anchor = jest.mocked(HomeMap).mock.calls.at(-1)![0].anchor!;
  await act(() => anchor.onProject([180, 250]));
  expect(screen.getByTestId('vehicle-map-callout')).toHaveStyle({ start: 55, bottom: 147 });
  expect(screen.getByRole('header', { name: 'Vehicle 1032' })).toBeVisible();
  expect(screen.getByText('Next stop: Geha Junction')).toBeVisible();
  await act(() => anchor.onProject([110, 90]));
  expect(screen.getByTestId('vehicle-map-callout')).toHaveStyle({ start: 8, top: 107 });
  await press('Close vehicle details');
  expect(screen.queryByRole('header', { name: 'Vehicle 1032' })).toBeNull();

  expect(screen.queryByRole('tab')).toBeNull();
  expect(router.push).not.toHaveBeenCalled();
});

test('line map uses the journey renderer and moves its pin with the expanded stop', async () => {
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await screen.findByRole("button", { name: /^Central Station,/ });
  await fireEvent(screen.getByTestId('line-map'), 'layout', { nativeEvent: { layout: { width: 360, height: 156 } } });
  await press(/^Geha Junction,/);
  const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(map.stops?.find((stop) => stop.id === 'geha')?.stationMode).toBe('bus');
  expect(map.route?.sources.itinerary.data.features[0].geometry.coordinates).toEqual(
    transitApi.getLine('51')!.stops.map((stop) => stop.coordinates),
  );
});

test('tapping a map stop opens its departures and fit route reissues the camera request', async () => {
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await screen.findByRole('button', { name: /^Central Station,/ });
  await fireEvent(screen.getByTestId('line-map'), 'layout', { nativeEvent: { layout: { width: 360, height: 280 } } });
  await fireEvent(screen.getByRole('button', {name: 'Expand stops'}), 'longPress');
  const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(map.interactive).toBe(true);
  const marker = map.stops?.find(stop => stop.name === 'Geha Junction');
  expect(marker).toMatchObject({id: 'geha', stationMode: 'bus'});
  await act(() => map.onSelectStop!(marker!.id));
  const stops = within(screen.getByTestId('line-stop-scroll'));
  expect(stops.getByRole('button', { name: /^Geha Junction,/, expanded: true })).toBeVisible();
  expect(stops.queryByTestId('line-map')).toBeNull();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.getByRole('button', { name: 'Expand stops' })).toBeVisible();
  expect(screen.queryByRole('button', {name: 'Expand map'})).toBeNull();
  const selected = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(selected.selectedStopId).toBe(marker!.id);
  await press('Fit route');
  expect(jest.mocked(HomeMap).mock.calls.at(-1)![0].recenterKey).toBe((selected.recenterKey ?? 0) + 1);
});

test('dragging the sheet leaves map rendering alone until release', async () => {
  await render(<LineScreen />, { wrapper: ScreenProvider });
  const map = await screen.findByTestId('line-map');
  await fireEvent(map, 'layout', { nativeEvent: { layout: { width: 360, height: 900 } } });
  const calls = jest.mocked(HomeMap).mock.calls;
  const count = calls.length;
  const previous = calls.at(-1)![0].contentInset!.bottom;
  const { usePanGesture } = jest.requireMock('react-native-gesture-handler');
  const gesture = usePanGesture.mock.calls.at(-1)[0];
  await act(() => {
    gesture.onActivate();
    for (let y = 0; y <= 240; y += 4) gesture.onUpdate({translationY: y});
  });
  expect(calls).toHaveLength(count);
  await act(() => gesture.onDeactivate({velocityY: 2000, canceled: false}));
  expect(screen.getByTestId('line-map')).toBe(map);
  expect(calls.at(-1)![0].contentInset!.bottom).toBeLessThan(previous);
});

test('changing sheet focus keeps the selected stop open', async () => {
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await screen.findByRole('button', { name: /^Central Station,/ });
  await press(/^Central Station,/);
  await press('Expand stops');
  expect(screen.queryByRole('button', { name: 'Expand map' })).toBeNull();
  await press('Restore split view');
  await fireEvent(screen.getByRole('button', {name: 'Expand stops'}), 'longPress');
  await press('Restore split view');
  expect(screen.getByRole('button', { name: /^Central Station,/, expanded: true })).toBeVisible();
});

test('station number is a static label, not an expandable control', async () => {
  mockParams = { id: 'central' };
  await render(<StationScreen />, {wrapper:ScreenProvider});
  await screen.findByRole('header', {name:'Central Station'});
  const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(map.selectedStopId).toBe('central');
  expect(map.stops?.[0].coordinates).toEqual(map.center);
  const number = '#' + transitApi.getStation('central')!.number;
  expect(screen.queryByRole('button', {name:number})).toBeNull();
  const label = screen.getByText(number);
  expect(label).toBeVisible();
  await fireEvent.press(label);
  expect(screen.queryByText(/^Stop number /)).toBeNull();
});

test('station sheet keeps arrivals visible without timetable tabs', async () => {
  mockParams = { id: 'central' };
  await render(<StationScreen />, {wrapper:ScreenProvider});
  await screen.findByRole('header', {name:'Central Station'});
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.queryByRole('button', {name: 'Expand map'})).toBeNull();
  await press('Expand station board');
  await press('Restore split view');
  await fireEvent(screen.getByRole('button', {name: 'Expand station board'}), 'longPress');
  await press('Center station');
  expect(jest.mocked(HomeMap).mock.calls.at(-1)?.[0].recenterKey).toBe(1);
  await press('Restore split view');
  expect(screen.getByRole('button', {name: /51 Tel Aviv Central Station/})).toBeVisible();
});

test('scheduled arrivals hide past trips and open the backend route and direction', async () => {
  mockParams = {id: 'central'};
  const station = transitApi.getStation('central')!;
  const catalog = jest.spyOn(transitApi, 'getStation').mockReturnValue({...station, gtfs: true});
  const trip = {tripId: 'sample', routeId: 'route-a', line: '51', directionId: 1 as const,
    stopId: 'central', stopSequence: 3, destination: 'North', mode: 'bus' as const, pickupType: 0};
  let finishBoard!: (value: Awaited<ReturnType<typeof backendClient.fetchDepartures>>) => void;
  const board = jest.spyOn(backendClient, 'fetchDepartures').mockImplementation(() => new Promise(resolve => { finishBoard = resolve; }));
  const response = {
    status: 'available', source: 'scheduled', departures: [
      {...trip, destination: 'Past', departureAt: new Date(Date.now() - 60000).toISOString()},
      {...trip, departureAt: new Date(Date.now() + 285000).toISOString()},
    ],
  } as const;
  try {
    await render(<StationScreen />, {wrapper: ScreenProvider});
    expect(await screen.findByLabelText('Loading departures…')).toHaveProp('accessibilityState', {busy: true});
    expect(screen.getByLabelText('Loading map…')).toHaveProp('accessibilityState', {busy: true});
    await act(() => jest.mocked(HomeMap).mock.calls.at(-1)?.[0].onMapReady?.());
    expect(screen.queryByLabelText('Loading map…')).toBeNull();
    await act(() => finishBoard({...response, departures: [...response.departures]}));
    const arrival = await screen.findByRole('button', {name: /51, North, 5 min, Scheduled/});
    expect(screen.queryByLabelText('Loading departures…')).toBeNull();
    expect(screen.queryByText('Past')).toBeNull();
    expect(screen.getByText('5 min')).toBeVisible();
    await fireEvent.press(arrival);
    expect(router.push).toHaveBeenCalledWith({pathname: '/lines/[id]', params: {id: 'route-a', source: 'gtfs', stationId: 'central', stationSequence: '3', direction: 'reverse'}});
  } finally {
    board.mockRestore();
    catalog.mockRestore();
  }
});

test('vehicle lookup never substitutes another vehicle and progress uses the actual trip', async () => {
  expect(await transitReader.getVehicleTrip('51', 'missing')).toBeNull();
  const trip = await transitReader.getVehicleTrip('51', '1032');
  expect(trip?.stopCount).toBe(6);
  expect(trip?.line.stops[trip.nextStopIndex].id).toBe('geha');
  const reverse = await transitReader.getLineDirection('51', 'reverse');
  expect(reverse?.stops[0].id).toBe('azrieli');
});

test('line and station favorites use the same profile source after returning to the screens', async () => {
  const { profileApi } = require('../../src/features/profile/api/profile');
  const { profileStorage } = require('../../src/features/profile/data/profile-storage');
  let stored: string | null = null;
  const read = jest.spyOn(profileStorage, 'read').mockImplementation(async () => stored);
  const write = jest.spyOn(profileStorage, 'write').mockImplementation(async (...args:unknown[]) => { stored = String(args[0]); });
  try {
    const line = await render(<LineScreen />, { wrapper: ScreenProvider });
    await screen.findByRole('button', { name: 'Favorite line' });
    await press('Favorite line');
    expect(await screen.findByRole('button', {name:'Remove favorite line',selected:true})).toBeTruthy();
    await line.unmount();
    mockParams = {id:'central'};
    const station = await render(<StationScreen />, {wrapper:ScreenProvider});
  await screen.findByRole('header', {name:'Central Station'});
    await press('Favorite stop');
    await station.unmount();
    expect(await profileApi.getProfile()).toMatchObject({favoriteLines:['51'],favoriteStations:['central']});
    const again = await render(<StationScreen />, {wrapper:ScreenProvider});
  await screen.findByRole('header', {name:'Central Station'});
    expect(await screen.findByRole('button', {name:'Remove favorite stop',selected:true})).toBeTruthy();
    await again.unmount();
  } finally { read.mockRestore(); write.mockRestore(); }
});

test('a selected line opens the stop list with the precise ride highlighted', async () => {
  const { routes } = await planningClient.listPreviewRoutes('home', {
    pickupMinutes: 15, dropoff: true, schedule: { mode: 'depart', at: new Date(2026,6,1,9,30).getTime() },
  });
  const route = routes[0];
  const leg = route.legs.find(l => 'line' in l)!;
  if (!('line' in leg)) throw Error('fixture missing ride');
  mockParams = {id: leg.line, routeId: route.id, legId: leg.legId};
  await render(<LineScreen />, { wrapper: ScreenProvider });
  const board = new RegExp('Board here'); const exit = new RegExp('Get off here');
  expect(await screen.findByRole('button', {name: board})).toBeVisible();
  expect(screen.queryByText("Your ride")).toBeNull();
  expect(screen.getByRole('button', {name:exit})).toBeVisible();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.queryByText('Planned service')).toBeNull();
  expect(screen.queryByText('Catalog service')).toBeNull();
  expect(screen.getByRole('button',{name:/Kiryat Moshe,/})).toBeVisible();
  expect(screen.getByRole('button',{name:/South Terminal,/})).toBeVisible();
  await press('Reverse direction');
  expect(await screen.findByRole('header',{name:'Kiryat Moshe'})).toBeVisible();
  expect(screen.queryByRole('button',{name:board})).toBeNull();
  await press('Reverse direction');
  expect(await screen.findByRole('button',{name:board})).toBeVisible();
});
test('expired context leaves the regular line screen usable', async () => {
  mockParams = {id:'51',routeId:'expired',legId:'expired'};
  await render(<LineScreen />, {wrapper: ScreenProvider});
  expect(await screen.findByText('Your planned ride is unavailable. Showing the line.')).toBeVisible();
  expect(screen.getByTestId('line-stop-scroll')).toBeVisible();
});

test('unrelated parent renders retain departure rows until their inputs change',async()=>{
  const {usePassages}=require('../../src/features/transit/components/line-stops');
  const spy=jest.spyOn(transitApi,'getLinePassages');
  function Probe({stop, tick}:{stop:string,tick:number}) {usePassages('51',stop,false); return null;}
  try {
    const view=await render(<Probe stop="central" tick={0}/>);
    const first=spy.mock.calls.length;
    for(let tick=1;tick<=10;tick++) await view.rerender(<Probe stop="central" tick={tick}/>);
    expect(spy).toHaveBeenCalledTimes(first);
    await view.rerender(<Probe stop="rothschild" tick={11}/>);
    expect(spy.mock.calls.length).toBeGreaterThan(first);
    await view.unmount();
  } finally {spy.mockRestore();}
});

test('the other direction never invents a stop sign, boarding point or timetable and opens the matching line', async () => {
  mockParams = { id: 'central' };
  const station = await render(<StationScreen />, {wrapper: ScreenProvider});
  await screen.findByRole('header', {name:'Central Station'});
  expect(screen.getByText('#31840')).toBeVisible();
  await press(/Other direction/);
  expect(await screen.findByText(/Boarding point unknown/)).toBeVisible();
  expect(screen.queryByText(/^#/)).toBeNull();
  await fireEvent.press(await screen.findByRole('button',{name:/51 Petah Tikva Central Station/}));
  expect(router.push).toHaveBeenCalledWith({pathname:'/lines/[id]', params:{id:'51',stationId:'central',direction:'reverse'}});
  await station.unmount();
  mockParams = {id:'51',direction:'reverse'};
  await render(<LineScreen />, {wrapper:ScreenProvider});
  expect(await screen.findByRole('header', {name:'Petah Tikva'})).toBeVisible();
});

test('a planned stop timetable uses the occurrence even without a catalog station', async () => {
  const {routes} = await planningClient.listPreviewRoutes('home', {pickupMinutes:0,dropoff:false,schedule:{mode:'depart',at:Date.UTC(2026,6,1,9,30)}});
  const route = routes[0], leg = route.legs.find(l => 'line' in l)!;
  if (!('line' in leg)) throw Error('fixture missing ride');
  mockParams = {id:leg.line,routeId:route.id,legId:leg.legId};
  await render(<LineScreen />, {wrapper:ScreenProvider});
  await fireEvent.press(await screen.findByRole('button',{name:/Get off here/}));
  expect(screen.getByText('Departure times unavailable for this stop.')).toBeVisible();
  expect(screen.getByRole('button', {name:/Get off here/, expanded:true})).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
});

test('a vehicle deep link opens the corresponding popup without leaving Line Details', async () => {
  mockParams = { id: '51', vehicle: '1032' };
  await render(<LineScreen />, { wrapper: ScreenProvider });
  await fireEvent(await screen.findByTestId('line-map'), 'layout', { nativeEvent: { layout: { width: 360, height: 380 } } });
  await act(() => jest.mocked(HomeMap).mock.calls.at(-1)![0].anchor?.onProject([180, 240]));
  expect(await screen.findByRole('header', { name: 'Vehicle 1032' })).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
});


test('station board caps the first fold without dropping any supplied service',async()=>{
  mockParams={id:'central'};
  const actual=transitApi.getStation('central')!;
  const board={...actual,arrivals:Array.from({length:13},(_,i)=>({...actual.arrivals[0],line:String(500+i),name:'Signed destination '+i}))};
  const stub=jest.spyOn(transitApi,'getStation').mockReturnValue(board);
  try {
    await render(<StationScreen/>, {wrapper:ScreenProvider});
    expect(await screen.findByText('Signed destination 11')).toBeVisible();
    expect(screen.queryByText('Signed destination 12')).toBeNull();
    await press('Show all lines');
    expect(screen.getByText('Signed destination 12')).toBeVisible();
    await press('Show fewer lines');
    expect(screen.queryByText('Signed destination 12')).toBeNull();
  } finally {stub.mockRestore();}
});

test('station arrivals give both sample times without guessing whether a rider can catch them', async () => {
  mockParams = { id: 'central' };
  await render(<StationScreen />, { wrapper: ScreenProvider });
  const arrival = await screen.findByRole('button', { name: /51 Tel Aviv Central Station.*in 2 minutes. Following departure in 12 minutes. Simulated times/ });
  expect(arrival).toBeVisible();
  expect(screen.queryByText(/likely missed|minutes? spare|min spare/i)).toBeNull();
  await fireEvent.press(arrival);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/lines/[id]', params: { id: '51', stationId: 'central' } });
});

test('a station link expands its stop once and centers the map', async () => {
  mockParams = {id: '51', stationId: 'geha'};
  await render(<LineScreen />, {wrapper: ScreenProvider});
  const row = await screen.findByRole('button', {name: /^Geha Junction,/, expanded: true});
  await fireEvent(screen.getByTestId('line-map'), 'layout', {nativeEvent: {layout: {width: 360, height: 600}}});
  expect(jest.mocked(HomeMap).mock.calls.at(-1)?.[0]).toMatchObject({
    selectedStopId: 'geha', center: transitApi.getLine('51')!.stops.find(s => s.id === 'geha')!.coordinates,
  });
  await fireEvent.press(row);
  expect(screen.getByRole('button', {name: /^Geha Junction,/, expanded: false})).toBeVisible();
});

test('station links resolve repeated visits by sequence and never guess on a mismatch', () => {
  const stops = [{id:'a:0', stationId:'a', stopSequence:2}, {id:'b:1', stationId:'b', stopSequence:4},
    {id:'a:2', stationId:'a', stopSequence:8}];
  expect(stationOccurrence(stops, 'a', '8')).toBe(2);
  expect(stationOccurrence(stops, 'a', '4')).toBe(-1);
  expect(stationOccurrence(stops, 'b', '9')).toBe(1);
  expect(stationOccurrence(stops, 'missing', '8')).toBe(-1);
});

test('default line overview does not scan for absent departure or vehicle targets', () => {
  let comparisons = 0;
  const stops = Array.from({length: 40}, (_, i) => ({
    get id() { comparisons++; return String(i); },
  }));
  expect(stopIndexById(stops, undefined)).toBe(-1);
  expect(stopIndexById(stops, undefined)).toBe(-1);
  expect(comparisons).toBe(0);
  expect(stopIndexById(stops, '2')).toBe(2);
  expect(comparisons).toBe(3);
  expect(stopIndexById(stops, 'missing')).toBe(-1);
});

test('retrying a failed line request recovers the same line in place', async () => {
  const load = jest.spyOn(transitReader, 'getLineDirection').mockRejectedValueOnce(new Error('offline'));
  try {
    await render(<LineScreen />, {wrapper:ScreenProvider});
    await fireEvent.press(await screen.findByRole('button', {name:'Retry loading line'}));
    expect(await screen.findByRole('button', {name:/^Central Station,/})).toBeVisible();
    expect(load).toHaveBeenLastCalledWith('51','forward');
    expect(router.push).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
});

test('Hebrew station arrivals announce minutes and simulated status', async () => {
  setLanguage('he');
  try {
    mockParams = { id: 'central' };
    await render(<StationScreen />, {wrapper:ScreenProvider});
    await screen.findByRole('header', {name:'Central Station'});
    expect(screen.getByLabelText(/51 .*בעוד 2 דקות.*הזמנים בהדמיה/)).toBeVisible();
  } finally { setLanguage('en'); }
});


test.each(['rail','light_rail'] as const)('%s terminal has no restriction section or boarding departures', async mode => {
  mockParams = {id: 'train-test', source: 'gtfs'};
  const metadata = jest.spyOn(backendClient, 'fetchLine').mockResolvedValue({
    id: 'train-test', shortName: '017', longName: 'Example', mode, agencyId: 'test', routeType: mode === 'rail' ? 2 : 0,
  });
  const stops = jest.spyOn(backendClient, 'fetchLineStops').mockResolvedValue([{id: 0, stops: [
    {id:'a', name:'Origin', lon:34, lat:32},
    {id:'b', name:'Terminus', lon:34.02, lat:32, noPickup:true},
  ]}]);
  const departures = jest.spyOn(backendClient, 'fetchDepartures');
  try {
    await render(<LineScreen />, {wrapper:ScreenProvider});
    await fireEvent.press(await screen.findByRole('button', {name:/^Terminus,/}));
    expect(screen.queryByText(/Drop-off only|Pickup only/)).toBeNull();
    expect(screen.getByRole('button', {name:'Station details'})).toBeVisible();
    expect(departures).not.toHaveBeenCalled();
  } finally {
    metadata.mockRestore();
    stops.mockRestore();
    departures.mockRestore();
  }
});

test('a GTFS search result uses the shared line screen and switches between published stop sequences', async () => {
  mockParams = {id: 'gtfs-51', source: 'gtfs'};
  const metadata = jest.spyOn(backendClient, 'fetchLine').mockResolvedValue({
    id: 'gtfs-51', shortName: '51', longName: 'Demo route', mode: 'bus', agencyId: 'test', routeType: 3,
  });
  const priorState = AppState.currentState;
  AppState.currentState = 'active';
  jest.mocked(getLastKnownPositionAsync).mockResolvedValueOnce({
    timestamp: Date.now(), coords: {longitude: 34.8, latitude: 31.9},
  } as NonNullable<Awaited<ReturnType<typeof getLastKnownPositionAsync>>>);
  const forward = [{id: 'a', name: 'North station', code: '100', lon: 34.8, lat: 32, restriction: 'pickup_only' as const},
    {id: 'b', name: 'South station', code: '101', lon: 34.8, lat: 31.9, restriction: 'dropoff_only' as const}];
  const stops = jest.spyOn(backendClient, 'fetchLineStops').mockResolvedValue([
    {id: 0, stops: forward, shape: [[34.8, 32], [34.81, 31.95], [34.8, 31.9]]},
    {id: 1, stops: [{...forward[1], name: 'South return station'}, forward[0]]},
  ]);
  const departures = jest.spyOn(backendClient, 'fetchDepartures').mockResolvedValue({
    source: 'scheduled', status: 'available', departures: [],
  });
  try {
    await render(<LineScreen />, {wrapper: ScreenProvider});
    expect(await screen.findByTestId('line-stop-scroll')).toBeVisible();
    expect(await screen.findByText('Nearest stop')).toBeVisible();
    expect(mockScrollToIndex).toHaveBeenCalledWith({index: 3, viewOffset: expect.any(Number), animated: false});
    expect(screen.getByText('Pickup only')).toBeVisible();
    expect(screen.getByText('Drop-off only')).toBeVisible();
    expect(screen.queryByText(/Toward.*Bus/i)).toBeNull();
    await press(/South station,.*Drop-off only/);
    expect(within(screen.getByTestId('line-stop-row-1')).queryByText('Drop-off only')).toBeNull();
    expect(screen.getByText('Drop-off only')).toBeVisible();
    expect(screen.getByRole('button', {name: /South station,.*Drop-off only/, expanded: true})).toBeVisible();
    expect(departures).not.toHaveBeenCalled();
    expect(mockScrollToIndex).toHaveBeenCalledTimes(1);
    await fireEvent(screen.getByTestId('line-map'), 'layout', {nativeEvent: {layout: {width: 390, height: 300}}});
    expect(screen.getByLabelText('Loading map…')).toHaveProp('accessibilityState', {busy: true});
    await act(() => jest.mocked(HomeMap).mock.calls.at(-1)?.[0].onMapReady?.());
    expect(screen.queryByLabelText('Loading map…')).toBeNull();
    expect(jest.mocked(HomeMap).mock.calls.at(-1)?.[0].route?.sources.itinerary.data)
      .toEqual(expect.objectContaining({features: [expect.objectContaining({
        geometry: {type: 'LineString', coordinates: [[34.8, 32], [34.81, 31.95], [34.8, 31.9]]},
      })]}));
    expect(screen.getByRole('button', {name: 'Fit route'})).toBeVisible();
    await act(() => jest.mocked(HomeMap).mock.calls.at(-1)?.[0].onMapRotated?.(true));
    expect(screen.getByRole('button', {name: 'Point map north'})).toBeVisible();
    expect(screen.getByRole('button', {name: 'Fit route'})).toBeVisible();
    expect(jest.mocked(HomeMap).mock.calls.at(-1)?.[0]).toMatchObject({
      individualStationSigns: true,
      stops: expect.arrayContaining([expect.objectContaining({id: 'a:0', stationMode: 'bus'})]),
    });
    await press(/^North station, Stop 100/);
    const stationLink = screen.getByRole('button', {name: 'Station details'});
    expect(within(stationLink).getByText('#100')).toBeVisible();
    expect(screen.queryByText('Station details')).toBeNull();
    expect(jest.mocked(HomeMap).mock.calls.at(-1)?.[0]).toMatchObject({
      selectedStopId: 'a:0', center: [34.8, 32], cameraMode: 'pan',
      stationFade: {fitZoom: expect.any(Number), mode: 'bus'},
    });
    await press('Station details');
    expect(router.push).toHaveBeenCalledWith({pathname: '/station/[id]', params: {id: 'a'}});
    await press('Reverse direction');
    expect(await screen.findByRole('button', {name: /^South return station,/})).toBeVisible();
    expect(stops).toHaveBeenCalledTimes(1);
  } finally {
    AppState.currentState = priorState;
    metadata.mockRestore();
    stops.mockRestore();
    departures.mockRestore();
  }
});
