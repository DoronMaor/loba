import { colors } from '@/theme';
import { render, screen } from '@testing-library/react-native';
import { getLineRide, listPreviewRoutes } from '../src/api/planning';
import { LineRide } from '../src/features/transit/line-ride';

const departure = new Date(2026, 6, 1, 9, 30).getTime();
const params = { departure: String(departure), pickup: '15' };

test('every planned line includes stops before and after the correct segment', async () => {
  const { routes } = await listPreviewRoutes('home', {
    pickupMinutes: 15, dropoff: true, schedule: { mode: 'depart', at: departure },
  });
  for (const route of routes) {
    for (const leg of route.legs) {
      if (!('line' in leg)) continue;
      const ride = getLineRide({ ...params, id: leg.line, routeId: route.id })!;
      expect(ride.board).toBeGreaterThan(0);
      expect(ride.exit).toBeLessThan(ride.stops.length - 1);
      expect(ride.exit - ride.board).toBe(leg.stops);
      expect(ride.stops[ride.board]).toBe(leg.from);
      expect(ride.stops[ride.exit]).toBe(leg.to);
      expect(ride.leg.boardAt).toBe(leg.boardAt);
      expect(ride.leg.alightAt).toBe(leg.alightAt);
    }
  }
  expect(getLineRide({ id: '51' })).toBeUndefined();
  expect(getLineRide({ ...params, id: 'R1', routeId: 'direct' })).toBeUndefined();
});

test('line 51 shows the full sequence while distinguishing the two possible exits', async () => {
  const ride = getLineRide({ ...params, id: '51', routeId: 'recommended' })!;
  const { rerender } = await render(<LineRide ride={ride} color={colors.bus} />);
  expect(screen.getByLabelText('Before boarding, Kiryat Moshe')).toBeVisible();
  expect(screen.getByLabelText(/Board here, Herzl .*9:51/)).toBeVisible();
  expect(screen.getByLabelText('On your ride, City Hall')).toBeVisible();
  expect(screen.getByLabelText('Get off here, Weizmann Institute, 10:02')).toBeVisible();
  expect(screen.getByLabelText('After your ride, South Terminal')).toBeVisible();
  expect(screen.getByText('6 min to transfer to R1')).toBeVisible();
  const direct = getLineRide({ ...params, id: '51', routeId: 'direct' })!;
  await rerender(<LineRide ride={direct} color={colors.bus} />);
  expect(screen.getByLabelText(/Get off here, Rehovot Mall/)).toBeVisible();
  expect(screen.getByLabelText('On your ride, Weizmann Institute')).toBeVisible();
  expect(screen.queryByText(/transfer to/)).toBeNull();
});
