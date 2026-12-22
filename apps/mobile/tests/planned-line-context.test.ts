import { planningClient } from '../src/api/planning';
test('resolves the exact quoted leg and stop occurrences, independent of names', async () => {
  const {routes: [route]} = await planningClient.listPreviewRoutes('home', { pickupMinutes: 0, dropoff: false });
  const context = await planningClient.getLineContext({id:'R1', routeId:route.id, legId:'transit-2'});
  expect(context?.stops[context.board].name).toBe('Rehovot Train Station');
  expect(context?.stops[context.exit].name).toBe('Science Park');
  expect(new Set(context?.stops.map(s => s.occurrenceId)).size).toBe(context?.stops.length);
  expect(context?.geometry).toBeUndefined();
  expect(context?.stops.every(s => !s.catalogStationId)).toBe(true);
  expect(await planningClient.getLineContext({id:'R1', routeId:route.id, legId:'transit-1'})).toBeUndefined();
  expect(await planningClient.getLineContext({id:'R1', routeId:'it-expired', legId:'transit-2'})).toBeUndefined();
});
