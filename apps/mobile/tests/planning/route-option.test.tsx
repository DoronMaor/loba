import { fireEvent, render, screen } from '@testing-library/react-native';
import { listPreviewRoutes } from '../../src/services/planning/planning';
import { RouteOption } from '../../src/features/planning/components/route-option';

test('a direct route shows its bus and opens from the entire card', async () => {
  const { routes } = await listPreviewRoutes('azrieli', { pickupMinutes: 0, dropoff: false });
  const direct = routes.find((route) => route.name === 'Direct')!;
  const select = jest.fn();
  await render(<RouteOption route={direct} onSelect={select} />);
  expect(screen.getByText(/No transfers/)).toBeVisible();
  expect(screen.getByText('51', {includeHiddenElements: true})).toBeTruthy();
  expect(screen.getByRole('button', {name: /Bus 51/})).toBeVisible();
  expect(screen.queryByLabelText('Bus 51')).toBeNull();
  await fireEvent.press(screen.getByText('42 min'));
  expect(select).toHaveBeenCalledTimes(1);
});

test('a pickup counts toward reaching the bus and the selected summary is read-only', async () => {
  const { routes } = await listPreviewRoutes('azrieli', { pickupMinutes: 10, dropoff: true, schedule: { mode: 'depart', at: new Date(2026, 4, 1, 9, 41).getTime() } });
  const fastest = routes.find((route) => route.name === 'Fastest')!;
  await render(<RouteOption route={fastest} />);
  expect(screen.getByText('Bus at 9:54')).toBeVisible();
  expect(screen.getByText(/14 min to reach the stop/)).toBeVisible();
  expect(screen.getByText(/1 transfer/)).toBeVisible();
  expect(screen.getByText('RE1')).toBeVisible();
  expect(screen.queryByRole('button')).toBeNull();
});

test('reversing to current location and delaying departure keeps route times consistent', async () => {
  const { trip, routes } = await listPreviewRoutes('current-location', {
    origin: 'Home', schedule: { mode: 'depart', at: new Date(2026, 4, 1, 10, 11).getTime() }, pickupMinutes: 0, dropoff: false,
  });
  expect(trip.origin).toBe('Home');
  expect(trip.destination.name).toBe('Current location');
  expect(routes[0].departuresAt).toBe('10:11');
  expect(routes[0].arrivalAt).toBe('10:45');
  expect(routes[0].legs.find((leg) => leg.kind === 'bus')).toMatchObject({ boardAt: '10:17' });
});

test('time comparisons use the recommended route only when available', async () => {
  const { routes } = await listPreviewRoutes('home', { pickupMinutes: 0, dropoff: false });
  const [recommended, fastest, direct] = routes;
  const { rerender } = await render(<RouteOption route={fastest} baseline={recommended.minutes} />);
  expect(screen.getByText('5 min faster')).toBeVisible();
  await rerender(<RouteOption route={direct} baseline={recommended.minutes} />);
  expect(screen.getByText('8 min longer')).toBeVisible();
  await rerender(<RouteOption route={fastest} />);
  expect(screen.queryByText('5 min faster')).toBeNull();
});

test('rail-first boarding and delay copy follows the service, not the bus fixture', async () => {
  const {routes} = await listPreviewRoutes('azrieli', {});
  const route = routes[0];
  const legs = route.legs.map(leg => leg.kind === 'bus' ? {...leg, kind:'train' as const} : leg);
  await render(<RouteOption route={{...route,legs}} />);
  expect(screen.getByText(/^Train at /)).toBeVisible();
  expect(screen.queryByText(/next bus|this bus/i)).toBeNull();
});

test('a zero-margin transfer is visible and spoken, never endorsed as Recommended', async () => {
  const {routes}=await listPreviewRoutes('azrieli',{pickupMinutes:0,dropoff:false});
  const route=routes.find(r=>r.recommended)!;
  await render(<RouteOption route={route} onSelect={jest.fn()}/>);
  expect(screen.getByText('No spare transfer time.')).toBeVisible();
  expect(screen.getByRole('button',{name:/Bus 51.*Light rail R1.*No spare transfer time/})).toBeVisible();
  expect(screen.queryByText('Recommended')).toBeNull();
});

test('a recommended route without warnings shows the Recommended badge pill', async () => {
  const { routes } = await listPreviewRoutes('azrieli', { pickupMinutes: 0, dropoff: false });
  const direct = { ...routes.find((r) => r.name === 'Direct')!, recommended: true };
  await render(<RouteOption route={direct} onSelect={jest.fn()} />);
  expect(screen.getByText('Recommended')).toBeVisible();
  expect(screen.getByRole('button', { name: /Bus 51.*Recommended/ })).toBeVisible();
});
