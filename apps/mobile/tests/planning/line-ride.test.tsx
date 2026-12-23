import { getLineRide, listPreviewRoutes } from '../../src/services/planning/planning';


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
