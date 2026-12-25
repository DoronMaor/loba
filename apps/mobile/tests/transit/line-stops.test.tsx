import { setLanguage } from '@/i18n/interface-locale';
import { stopIndexById } from '../../src/features/transit/lib/stop-index';
import { planningClient } from '../../src/services/planning/planning';
import { transitReader } from '../../src/services/transit/transit-reader';
import { act, fireEvent, render, screen, within } from '@testing-library/react-native';
import { router } from 'expo-router';
import { ApiQueryProvider } from '../../src/lib/query/query-provider';
import { backendClient } from '@/services/api/backend-client';
import { transitApi } from '../../src/services/transit/transit';
import { HomeMap } from '../../src/features/home/components/home-map';
import { LineScreen } from '../../src/features/transit/screens/line-screen';
import { StationScreen } from '../../src/features/transit/screens/station-screen';

let mockParams: { id: string; source?: string; direction?: string; vehicle?: string; routeId?: string;legId?:string; departure?:string };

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

test('a stop expands in place and the menu opens departures for that stop', async () => {
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
  await screen.findByRole("button", { name: /^Central Station,/ });
  await press(/^Central Station,/);
  expect(router.push).not.toHaveBeenCalled();
  expect(screen.getAllByText('Estimated')).toHaveLength(1);
  expect(screen.getAllByText('Scheduled')).toHaveLength(3);
  await press(/^Geha Junction,/);
  expect(screen.queryByLabelText('Options for Central Station')).toBeNull();
  await press('Options for Geha Junction');
  await press('Timetable');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'geha', opposite: '0', timetable: '51' } });
});

test('reversing clears the preview and station details retain direction', async () => {
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
  await screen.findByRole("button", { name: /^Central Station,/ });
  await press(/^Central Station,/);
  await press('Reverse direction');
  await screen.findByRole('button', {name: /^Central Station,/});
  expect(screen.queryByText('Estimated')).toBeNull();
  await press(/^Central Station,/);
  expect(screen.getAllByText('Scheduled')).toHaveLength(4);
  await press('Options for Central Station');
  await press('Station details');
  expect(router.push).toHaveBeenCalledWith({ pathname: '/station/[id]', params: { id: 'central', opposite: '1' } });
});

test('vehicle details follow the marker projection as the map moves', async () => {
  mockParams = { id: '51' };
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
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
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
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
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
  await screen.findByRole('button', { name: /^Central Station,/ });
  await fireEvent(screen.getByTestId('line-map'), 'layout', { nativeEvent: { layout: { width: 360, height: 280 } } });
  await press('Expand map');
  const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
  expect(map.interactive).toBe(true);
  expect(map.stops?.find(stop => stop.id === 'geha')?.selectable).toBe(true);
  await act(() => map.onSelectStop?.('geha'));
  const stops = within(screen.getByTestId('line-stop-scroll'));
  expect(stops.getByRole('button', { name: /^Geha Junction,/, expanded: true })).toBeVisible();
  expect(stops.queryByTestId('line-map')).toBeNull();
  expect(screen.queryByRole('tab')).toBeNull();
  expect(screen.getByRole('button', { name: 'Expand map', expanded: false })).toBeVisible();
  await press('Fit route');
  expect(jest.mocked(HomeMap).mock.calls.at(-1)![0].recenterKey).toBe((map.recenterKey ?? 0) + 1);
});

test('station number is a static label, not an expandable control', async () => {
  mockParams = { id: 'central' };
  await render(<StationScreen />, {wrapper:ApiQueryProvider});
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

test('station tabs, line filters and dates expose the shared selected styling', async () => {
  mockParams = { id: 'central' };
  await render(<StationScreen />, {wrapper:ApiQueryProvider});
  await screen.findByRole('header', {name:'Central Station'});
  expect(screen.getByRole('tab', { name: 'Arrivals', selected: true })).toBeVisible();
  await fireEvent.press(screen.getByRole('tab', { name: 'Timetable' }));
  expect(screen.getByRole('tab', { name: 'Timetable', selected: true })).toBeVisible();
  expect(screen.getByRole('button', { name: 'All lines', selected: true })).toBeVisible();
  await press('51');
  expect(screen.getByRole('button', { name: '51', selected: true })).toBeVisible();
  expect(screen.getByLabelText(/51, Scheduled 20:42, Expected 20:44/)).toBeVisible();
  await press('Next date');
  expect(screen.getByLabelText(/51, Scheduled 20:42, No prediction, Scheduled/)).toBeVisible();
  expect(screen.getByRole('button', { name: '51', selected: true })).toBeVisible();
  expect(screen.getAllByTestId('selection-fill')).toHaveLength(3);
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
    const line = await render(<LineScreen />, { wrapper: ApiQueryProvider });
    await screen.findByRole('button', { name: 'Favorite line' });
    await press('Favorite line');
    expect(await screen.findByRole('button', {name:'Remove favorite line',selected:true})).toBeTruthy();
    await line.unmount();
    mockParams = {id:'central'};
    const station = await render(<StationScreen />, {wrapper:ApiQueryProvider});
  await screen.findByRole('header', {name:'Central Station'});
    await press('Favorite stop');
    await station.unmount();
    expect(await profileApi.getProfile()).toMatchObject({favoriteLines:['51'],favoriteStations:['central']});
    const again = await render(<StationScreen />, {wrapper:ApiQueryProvider});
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
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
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
  await render(<LineScreen />, {wrapper: ApiQueryProvider});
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
  const station = await render(<StationScreen />, {wrapper: ApiQueryProvider});
  await screen.findByRole('header', {name:'Central Station'});
  expect(screen.getByText('#31840')).toBeVisible();
  await press(/Other direction/);
  expect(await screen.findByText(/Boarding point unknown/)).toBeVisible();
  expect(screen.queryByText(/^#/)).toBeNull();
  await fireEvent.press(screen.getByRole('tab', { name:'Timetable' }));
  expect(screen.getByText('Timetable unavailable for this direction.')).toBeVisible();
  await fireEvent.press(screen.getByRole('tab', { name:'Arrivals' }));
  await fireEvent.press(await screen.findByRole('button',{name:/51 Petah Tikva Central Station/}));
  expect(router.push).toHaveBeenCalledWith({pathname:'/lines/[id]', params:{id:'51',direction:'reverse'}});
  await station.unmount();
  mockParams = {id:'51',direction:'reverse'};
  await render(<LineScreen />, {wrapper:ApiQueryProvider});
  expect(await screen.findByRole('header', {name:'Petah Tikva'})).toBeVisible();
});

test('a planned stop timetable uses the occurrence even without a catalog station', async () => {
  const {routes} = await planningClient.listPreviewRoutes('home', {pickupMinutes:0,dropoff:false,schedule:{mode:'depart',at:Date.UTC(2026,6,1,9,30)}});
  const route = routes[0], leg = route.legs.find(l => 'line' in l)!;
  if (!('line' in leg)) throw Error('fixture missing ride');
  mockParams = {id:leg.line,routeId:route.id,legId:leg.legId};
  await render(<LineScreen />, {wrapper:ApiQueryProvider});
  await fireEvent.press(await screen.findByRole('button',{name:/Get off here/}));
  expect(screen.getByText('Departure times unavailable for this stop.')).toBeVisible();
  expect(screen.getByRole('button', {name:/Get off here/, expanded:true})).toBeVisible();
  expect(router.push).not.toHaveBeenCalled();
});

test('a vehicle deep link opens the corresponding popup without leaving Line Details', async () => {
  mockParams = { id: '51', vehicle: '1032' };
  await render(<LineScreen />, { wrapper: ApiQueryProvider });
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
    await render(<StationScreen/>, {wrapper:ApiQueryProvider});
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
  await render(<StationScreen />, { wrapper: ApiQueryProvider });
  const arrival = await screen.findByRole('button', { name: /51 Tel Aviv Central Station.*in 2 minutes. Following departure in 12 minutes. Simulated times/ });
  expect(arrival).toBeVisible();
  expect(screen.queryByText(/likely missed|minutes? spare|min spare/i)).toBeNull();
  await fireEvent.press(arrival);
  expect(router.push).toHaveBeenCalledWith({ pathname: '/lines/[id]', params: { id: '51' } });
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
    await render(<LineScreen />, {wrapper:ApiQueryProvider});
    await fireEvent.press(await screen.findByRole('button', {name:'Retry loading line'}));
    expect(await screen.findByRole('button', {name:/^Central Station,/})).toBeVisible();
    expect(load).toHaveBeenLastCalledWith('51','forward');
    expect(router.push).not.toHaveBeenCalled();
  } finally { load.mockRestore(); }
});

test('Hebrew station timetable announces localized sample status and delay', async () => {
  setLanguage('he');
  try {
    mockParams = { id: 'central' };
    await render(<StationScreen />, {wrapper:ApiQueryProvider});
    await screen.findByRole('header', {name:'Central Station'});
    await fireEvent.press(screen.getByRole('tab', {name:'לוח זמנים'}));
    expect(screen.getByLabelText(/51, מתוכנן 20:42, צפוי 20:44, איחור של 2 דק׳/)).toBeVisible();
  } finally { setLanguage('en'); }
});


test('a GTFS search result uses the shared line screen and switches between published stop sequences', async () => {
  mockParams = {id: 'gtfs-51', source: 'gtfs'};
  const metadata = jest.spyOn(backendClient, 'fetchLines').mockResolvedValue([{
    id: 'gtfs-51', shortName: '51', longName: 'Demo route', mode: 'bus', agencyId: 'test', routeType: 3,
  }]);
  const forward = [{id: 'a', name: 'North station', code: '100', lon: 34.8, lat: 32},
    {id: 'b', name: 'South station', code: '101', lon: 34.8, lat: 31.9}];
  const stops = jest.spyOn(backendClient, 'fetchLineStops').mockResolvedValue([
    {id: 0, stops: forward, shape: [[34.8, 32], [34.81, 31.95], [34.8, 31.9]]},
    {id: 1, stops: [{...forward[1], name: 'South return station'}, forward[0]]},
  ]);
  const departures = jest.spyOn(backendClient, 'fetchDepartures').mockResolvedValue({
    source: 'scheduled', status: 'available', departures: [],
  });
  try {
    await render(<LineScreen />, {wrapper: ApiQueryProvider});
    expect(await screen.findByTestId('line-stop-scroll')).toBeVisible();
    await fireEvent(screen.getByTestId('line-map'), 'layout', {nativeEvent: {layout: {width: 390, height: 300}}});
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
    expect(jest.mocked(HomeMap).mock.calls.at(-1)?.[0]).toMatchObject({
      selectedStopId: 'a:0', center: [34.8, 32], cameraMode: 'pan',
      stationFade: {fitZoom: expect.any(Number), mode: 'bus'},
    });
    await press('Options for North station');
    await press('Station details');
    expect(router.push).toHaveBeenCalledWith({pathname: '/station/[id]', params: {id: 'a'}});
    await press('Reverse direction');
    expect(await screen.findByRole('button', {name: /^South return station,/})).toBeVisible();
    expect(stops).toHaveBeenCalledTimes(1);
  } finally {
    metadata.mockRestore();
    stops.mockRestore();
    departures.mockRestore();
  }
});
