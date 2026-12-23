import { getLineService } from '../../src/services/transit/line-service';
import { planningClient } from '../../src/services/planning/planning';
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

test('one selected service owns the whole timeline, map and timetable in each direction', async () => {
  const {routes} = await planningClient.listPreviewRoutes('work', {pickupMinutes:0, dropoff:false});
  for (const route of routes) for (const leg of route.legs) {
    if (!('line' in leg)) continue;
    const params = {id: leg.line, routeId: route.id, legId: leg.legId};
    const service = (await getLineService(params,'forward'))!;
    const {line,highlight,passages} = service;
    expect(line.stops[highlight!.board].name).toBe(leg.from);
    expect(line.stops[highlight!.exit].name).toBe(leg.to);
    expect(highlight!.board).toBeGreaterThan(0);
    expect(highlight!.exit).toBeLessThan(line.stops.length-1);
    expect(passages![line.stops[highlight!.board].id][0].expected).toBe(leg.boardAt);
    expect(line.rideShape).toEqual(line.shape!.slice(highlight!.board,highlight!.exit+1));
    const reverse = (await getLineService(params,'reverse'))!;
    expect(reverse.line.stops.map(s=>s.id)).toEqual(line.stops.map(s=>s.id).reverse());
    expect(reverse.highlight).toBeUndefined();
    expect(reverse.line.rideShape).toBeUndefined();
  }
});
