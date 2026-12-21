import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { listPreviewRoutes } from '../src/api/planning';
import { RouteItinerary } from '../src/features/planning/route-itinerary';

jest.mock('react-native-reanimated', () => require('./motion-mock'));
jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../src/features/home/home-map', () => ({ HomeMap: jest.fn(() => null) }));
jest.mock('../src/features/home/open-free-map', () => ({ OpenFreeMap: () => null }));
jest.mock('../src/components/selection-feedback', () => ({ confirmSelection: jest.fn() }));
jest.mock('react-native-safe-area-context', () => ({
  useSafeAreaInsets: () => ({ top: 0, bottom: 0, left: 0, right: 0 }),
}));

test('the timeline shows both services, transfer guidance and the scheduled start', async () => {
  const { routes } = await listPreviewRoutes('work', {
    pickupMinutes: 0, dropoff: false, schedule: { mode: 'depart', at: new Date(2026, 4, 1, 9, 41).getTime() },
  });
  await render(<RouteItinerary origin="Home" destination="Work" route={routes[0]} />);
  expect(screen.getByText('9:41')).toBeVisible();
  expect(screen.getByText('Arrive 10:15')).toBeVisible();
  expect(screen.getAllByText('Board at')).toHaveLength(2);
  expect(screen.getAllByText('Get off at')).toHaveLength(2);
  expect(screen.getByText(/6 min transfer/)).toBeVisible();
  await fireEvent.press(screen.getByRole('button', { name: /Light rail R1/ }));
  expect(router.push).toHaveBeenCalledWith({ pathname: '/lines/[id]', params: { id: 'R1', routeId: 'recommended', departure: String(routes[0].departure), pickup: '0' } });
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
  await fireEvent(screen.getByTestId('journey-step-panel'), 'layout', { nativeEvent: { layout: { width: 360, height: 83 } } });
  await press('Next');
  expect(screen.getByText(/^2\//)).toBeVisible();
  await press('All steps');
  expect(screen.getByTestId('journey-itinerary')).toBeVisible();
  expect(screen.queryByText('Now')).toBeNull();
  await fireEvent.press(screen.getByTestId('journey-row-3'));
  expect(screen.getByText(/^4\//)).toBeVisible();
  await press('Show whole route');
  expect(screen.getByText(/^4\//)).toBeVisible();
  await press('Close route map');
  expect(screen.queryByTestId('journey-step-panel')).toBeNull();
  expect(screen.getByRole('button', { name: 'Expand route map' })).toBeVisible();
});
