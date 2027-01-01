import { HomeMap } from '@/features/home/components/home-map';
import { fitRoute } from '@/features/journey/lib/ride-guidance';
import { AppColorSchemeContext, colors, themes } from '@/theme/index';
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { backendClient } from '@/services/api/backend-client';
import { setLanguage } from '@/i18n/interface-locale';
import { fireEvent, render, screen, waitFor } from '@testing-library/react-native';
import { router } from 'expo-router';
import { listPreviewRoutes } from '../../src/services/planning/planning';
import { ScreenProvider } from '../helpers/screen-provider';
import { LineScreen } from '../../src/features/transit/screens/line-screen';
import { JourneyMapPreview } from '../../src/features/planning/components/route-map-preview';
import { RouteItinerary } from '../../src/features/planning/components/route-itinerary';

const mockListStart = jest.fn();
jest.mock('@shopify/flash-list', () => ({
  FlashList: (props: {initialScrollIndex?: number}) => {
    mockListStart(props.initialScrollIndex);
    return require('react').createElement(require('react-native').FlatList, props);
  },
}));
jest.mock('react-native-gesture-handler', () => ({
  GestureDetector: ({ children }: { children: React.ReactNode }) => children,
  usePanGesture: (config: unknown) => config,
}));
jest.mock('react-native-worklets', () => ({ scheduleOnRN: (fn: Function, ...args: unknown[]) => fn(...args) }));
jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
let mockLineParams: Record<string,string> = {};
jest.mock('expo-router', () => ({ useIsFocused: () => true, router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => mockLineParams, useFocusEffect: (fn: () => void) => require('react').useEffect(fn,[fn]) }));
const mockActiveMaps = new Set<symbol>();
jest.mock('../../src/features/home/components/home-map', () => ({
  HomeMap: jest.fn(() => { require('react').useEffect(() => {const id=Symbol(); mockActiveMaps.add(id); return () => {mockActiveMaps.delete(id);};},[]); return null; }),
  MapFallback: () => null,
}));
jest.mock('../../src/features/home/components/open-free-map', () => ({ OpenFreeMap: () => null }));
jest.mock('../../src/components/ui/selection-feedback', () => ({ confirmSelection: jest.fn(), playHaptic: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

test('the timeline shows both services, transfer guidance and the scheduled start', async () => {
  const { routes } = await listPreviewRoutes('work', {
    pickupMinutes: 0, dropoff: false, schedule: { mode: 'depart', at: new Date(2026, 4, 1, 9, 41).getTime() },
  });
  const view = await render(<RouteItinerary origin="Home" destination="Work" route={routes[0]} />);
  expect(screen.getByText('9:41')).toBeVisible();
  expect(screen.getByText('Arrive 10:15')).toBeVisible();
  expect(screen.getAllByText('Board at')).toHaveLength(2);
  expect(screen.getAllByText('Get off at')).toHaveLength(2);
  expect(screen.getByText(/6 min transfer/)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: /Light rail R1/ }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/lines/[id]', params: { id: 'R1', routeId: routes[0].id, legId: 'transit-2' } });
  mockLineParams = (jest.mocked(router.push).mock.calls.at(-1)![0] as {params: Record<string,string>}).params;
  await view.rerender(<ScreenProvider><LineScreen /></ScreenProvider>);
  expect(await screen.findByRole('button', {name: /Board here/})).toBeVisible();
  expect(screen.getByTestId('line-stop-scroll')).toBeVisible();
  await fireEvent.press(screen.getByRole('button', {name:'Back'}));
  expect(router.back).toHaveBeenCalledTimes(1);

});

test('direct trips retain private rides and identify overnight arrivals without a transfer', async () => {
  const { routes } = await listPreviewRoutes('home', {
    pickupMinutes: 15, dropoff: true, schedule: { mode: 'depart', at: new Date(2026, 4, 1, 23, 30).getTime() },
  });
  await render(<RouteItinerary origin="Work" destination="Home" route={routes[2]} />);
  expect(screen.getByText(/Private ride to transit/)).toBeVisible();
  expect(screen.getByText(/Private ride from transit/)).toBeVisible();
  expect(screen.getByText(/Arrive .* at 0:37/)).toBeVisible();
  expect(screen.queryByText(/transfer/)).toBeNull();
  expect(screen.getByRole('button', { name: /Bus 51/ })).toBeVisible();
});

test('the preview reuses journey navigation and closes back to the itinerary', async () => {
  const { routes } = await listPreviewRoutes('work', { pickupMinutes: 0, dropoff: false });
  await render(<JourneyMapPreview origin="Home" destination="Work" route={routes[0]} />);
  expect(screen.queryByText("View map")).toBeNull();
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
  await press('View route map');
  await fireEvent(screen.getByTestId('journey-pager-viewport'), 'layout', { nativeEvent: { layout: { width: 360, height: 83 } } });
  await press('Next');
  expect(screen.getByText(/^Preview · 2\//)).toBeVisible();
  await press('All steps');
  expect(screen.getByTestId('journey-itinerary')).toBeVisible();
  expect(screen.queryByText('Now')).toBeNull();
  await fireEvent.press(screen.getByTestId('journey-row-3'));
  expect(screen.getByText(/^Preview · 4\//)).toBeVisible();
  await press('Show whole route');
  expect(screen.getByText(/^Preview · 4\//)).toBeVisible();
  await press('Close route map');
  expect(screen.queryByTestId('journey-step-panel')).toBeNull();
  expect(screen.getByRole('button', { name: 'View route map' })).toBeVisible();
});

test('the route map only mounts while the preview is open', async () => {
  const {routes} = await listPreviewRoutes('azrieli', {});
  const view = await render(
    <AppColorSchemeContext.Provider value="dark">
      <JourneyMapPreview route={routes[0]} origin="Home" destination="Azrieli" />
    </AppColorSchemeContext.Provider>
  );
  expect(screen.queryByTestId('inline-route-map-frame')).toBeNull();
  expect(mockActiveMaps.size).toBe(0);
  await fireEvent.press(screen.getByLabelText('View route map'));
  expect(screen.getByTestId('expanded-route-map')).toHaveStyle({backgroundColor: themes.dark.colors.mapBg});
  expect(mockActiveMaps.size).toBe(1);
  await fireEvent.press(screen.getByLabelText('Close route map'));
  expect(mockActiveMaps.size).toBe(0);
  await view.unmount(); expect(mockActiveMaps.size).toBe(0);
});

test('Hebrew transit steps explain duration, stop count and line-details action', async () => {
  const locale = jest.spyOn(require('@/i18n/interface-locale'), 'atlasCopy').mockImplementation((...args: unknown[]) => args[1]);
  try {
    const {routes} = await listPreviewRoutes('work', {pickupMinutes:0,dropoff:false});
    await render(<RouteItinerary origin="Home" destination="Work" route={routes[0]} />);
    expect(screen.getAllByRole('button',{name:/דקות, .* תחנות. הצגת פרטי הקו/}).length).toBeGreaterThan(0);
    expect(screen.getAllByText(/דק׳ · .* תחנות/).length).toBeGreaterThan(0);
  } finally { locale.mockRestore(); }
});

test('Hebrew localizes walking and platform transfer labels', async () => {
  setLanguage('he');
  try {
    const { routes } = await listPreviewRoutes('work', { pickupMinutes: 0, dropoff: false });
    await render(<RouteItinerary origin="Home" destination="Work" route={routes[0]} />);
    expect(screen.getByRole('header', { name: 'Work' })).toHaveStyle({ textAlign: 'right' });
    expect(screen.getByText('הליכה · 4 דק׳ · 280 מ׳')).toHaveStyle({ textAlign: 'right' });
    expect(screen.getByText('מחיר הנסיעה')).toHaveStyle({ textAlign: 'right' });
    expect(screen.getByLabelText('החלפה · 6 דק׳ · הליכה לרציף')).toBeVisible();
  } finally {
    setLanguage('en');
  }
});

test.each([
  ['bus', 'bus', 'Bus'],
  ['train', 'rail', 'Train'],
  ['lightRail', 'light_rail', 'Light rail'],
] as const)('backend %s tap opens the supplied route and highlights its segment', async (kind, mode, label) => {
  const client = new QueryClient();
  const { routes } = await listPreviewRoutes('work', { pickupMinutes: 0, dropoff: false });
  const bus = routes[0].legs.find(leg => leg.kind === 'bus');
  if (!bus || !('line' in bus)) throw new Error('Expected a bus leg');
  const route = { ...routes[0], source: 'simulated', legs: [{ ...bus, kind, gtfsRouteId: 'route-b', fromStopId: 'b', toStopId: 'd', stops: 2 }] };
  const search = jest.spyOn(backendClient, 'fetchLines');
  const metadata = jest.spyOn(backendClient, 'fetchLine').mockResolvedValue({
    id: 'route-b', mode, agencyId: 'agency', routeType: 3, shortName: bus.line, longName: 'Test route',
  });
  const stops = jest.spyOn(backendClient, 'fetchLineStops').mockResolvedValue([{ id: 0,
    stops: ['a','b','c','d','e'].map((id, i) => ({id, name: id, lon: 34 + i * 0.01, lat: 32})),
    shape: [[34,32], [34.04,32]],
  }]);
  try {
    const view = await render(<RouteItinerary origin="Home" destination="Work" route={route} />);
    await fireEvent.press(screen.getByRole('button', { name: new RegExp(label + ' .*View line details') }));
    mockLineParams = (jest.mocked(router.push).mock.calls.at(-1)![0] as {params: Record<string,string>}).params;
    expect(mockLineParams).toEqual({ id: 'route-b', source: 'gtfs', fromStopId: 'b', toStopId: 'd',
      boardAt: bus.boardAt, alightAt: bus.alightAt, stopCount: '2' });
    await view.rerender(<QueryClientProvider client={client}><LineScreen /></QueryClientProvider>);
    await waitFor(() => expect(stops).toHaveBeenCalledWith('route-b', expect.anything()));
    expect(metadata).toHaveBeenCalledWith('route-b', expect.anything());
    expect(search).not.toHaveBeenCalled();
    expect(await screen.findByRole('button', { name: /Board here/ })).toBeVisible();
    expect(screen.getByRole('button', { name: /Get off here/ })).toBeVisible();
    for (const index of [1, 2, 3]) {
      expect(screen.getByTestId(`line-stop-row-${index}`)).toHaveStyle({backgroundColor: colors.accentSoft});
    }
    expect(screen.getByTestId('line-stop-row-4')).not.toHaveStyle({backgroundColor: colors.accentSoft});
    expect(mockListStart).toHaveBeenLastCalledWith(1);
    await fireEvent(screen.getByTestId('line-map'), 'layout', {nativeEvent: {layout: {width: 360, height: 300}}});
    const map = jest.mocked(HomeMap).mock.calls.at(-1)![0];
    const fit = fitRoute([[34.01,32], [34.03,32]], 360, 300);
    // Each mode rounds down inside its own sign fade band.
    expect(map).toMatchObject({...fit, zoom: kind === 'lightRail' ? 12.5 : fit.zoom});
    expect(map.route?.sources.itinerary.data.features.map(f => f.properties.muted)).toEqual([true, false]);
    await fireEvent(screen.getByTestId('line-map'), 'layout', {nativeEvent: {layout: {width: 540, height: 300}}});
    expect(map.stops?.[0].stationMode).toBe(kind);
    const wider = fitRoute([[34.01,32], [34.03,32]], 540, 300);
    expect(jest.mocked(HomeMap).mock.calls.at(-1)![0].zoom).toBe(kind === 'bus' ? 13.5 : wider.zoom);
    await fireEvent(screen.getByTestId('line-map'), 'layout', {nativeEvent: {layout: {width: 720, height: 300}}});
    expect(jest.mocked(HomeMap).mock.calls.at(-1)![0].zoom).toBeGreaterThanOrEqual(14);
  } finally {
    await screen.unmount();
    client.clear();
    jest.restoreAllMocks();
    mockLineParams = {};
  }
});

test('Hebrew train, walking and transfer rows keep numbers and provider names legible', async () => {
  setLanguage('he');
  try {
    const {routes} = await listPreviewRoutes('work', {pickupMinutes:0,dropoff:false});
    const train = routes[1].legs.find(leg => leg.kind === 'train');
    if (!train || !('line' in train)) throw new Error('Expected train');
    const route = {...routes[1], source:'simulated', legs:[
      {kind:'walk' as const, duration: 3, label:'Walk · 3 min · 250 m'},
      {kind:'transfer' as const, duration: 2, label:'Transfer · 2 min'},
      {...train, line:'017', gtfsRouteId:'rail-17', headsign:'North / מרכז', stops:1},
    ]};
    await render(<RouteItinerary origin="Home" destination="Work" route={route} />);
    expect(screen.getByText('הליכה · 3 דק׳ · 250 מ׳')).toBeVisible();
    expect(screen.getByText('החלפה · 2 דק׳')).toBeVisible();
    expect(screen.getByText(/דק׳ · תחנה אחת/)).toBeVisible();
    await fireEvent.press(screen.getByRole('button', {name: /רכבת 017.*North .*מרכז.*הצגת פרטי הקו/}));
    expect(router.push).toHaveBeenCalledWith(expect.objectContaining({params: expect.objectContaining({id:'rail-17'})}));
  } finally { setLanguage('en'); }
});
