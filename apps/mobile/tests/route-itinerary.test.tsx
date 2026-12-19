import { fireEvent, render, screen } from '@testing-library/react-native';
import { router } from 'expo-router';
import { listPreviewRoutes } from '../src/api/planning';
import { RouteItinerary } from '../src/features/planning/route-itinerary';

jest.mock('expo-router', () => ({ router: { push: jest.fn() } }));
jest.mock('../src/features/planning/route-map-preview', () => ({ RouteMapPreview: () => null }));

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
  await fireEvent.press(screen.getByRole('button', { name: /Rail R1/ }));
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
