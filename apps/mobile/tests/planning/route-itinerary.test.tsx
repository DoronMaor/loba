import { setLanguage } from '@/i18n/interface-locale';
import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { listPreviewRoutes } from '../../src/services/planning/planning';
import { ApiQueryProvider } from '../../src/lib/query/query-provider';
import { LineScreen } from '../../src/features/transit/screens/line-screen';
import { JourneyMapPreview } from '../../src/features/planning/components/route-map-preview';
import { RouteItinerary } from '../../src/features/planning/components/route-itinerary';

jest.mock('react-native-reanimated', () => require('../helpers/motion-mock'));
let mockLineParams: Record<string,string> = {};
jest.mock('expo-router', () => ({ useIsFocused: () => true, router: { push: jest.fn(), back: jest.fn(), canGoBack: () => true }, useLocalSearchParams: () => mockLineParams, useFocusEffect: (fn: () => void) => require('react').useEffect(fn,[fn]) }));
const mockActiveMaps = new Set<symbol>();
jest.mock('../../src/features/home/components/home-map', () => ({
  HomeMap: jest.fn(() => { require('react').useEffect(() => {const id=Symbol(); mockActiveMaps.add(id); return () => {mockActiveMaps.delete(id);};},[]); return null; }),
  MapFallback: () => null,
}));
jest.mock('../../src/features/home/components/open-free-map', () => ({ OpenFreeMap: () => null }));
jest.mock('../../src/components/ui/selection-feedback', () => ({ confirmSelection: jest.fn() }));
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
  await view.rerender(<ApiQueryProvider><LineScreen /></ApiQueryProvider>);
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
  await render(<RouteItinerary origin="Home" destination="Work" route={routes[0]} />);
  const press = (name: string) => fireEvent.press(screen.getByRole('button', { name }));
  await press('Expand route map');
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
  expect(screen.getByRole('button', { name: 'Expand route map' })).toBeVisible();
});

test('expanding and closing the route keeps only one active map renderer', async () => {
  const {routes} = await listPreviewRoutes('azrieli', {});
  const view=await render(<JourneyMapPreview route={routes[0]} origin="Home" destination="Azrieli" />);
  await fireEvent(screen.getByTestId('inline-route-map-frame'),'layout',{nativeEvent:{layout:{width:340,height:220}}});
  expect(mockActiveMaps.size).toBe(1); // Inline MapLibre view.
  await fireEvent.press(screen.getByLabelText('Expand route map'));
  expect(mockActiveMaps.size).toBe(1);
  await fireEvent.press(screen.getByLabelText('Close route map'));
  expect(mockActiveMaps.size).toBe(1);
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
