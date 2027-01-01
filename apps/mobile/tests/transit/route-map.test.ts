import { loadTestCatalog } from '../helpers/transit-catalog';
import { listPreviewRoutes } from '../../src/services/planning/planning';
import { transitApi } from '../../src/services/transit/transit';
import { createRouteMapStyle, getSampleRouteBuses } from '../../src/services/transit/route-map';

beforeAll(loadTestCatalog);

test('the selected itinerary supplies the geometry for the offline map', async () => {
  const preview = await listPreviewRoutes('azrieli', { pickupMinutes: 0, dropoff: false });
  const route = preview.routes.find((candidate) => candidate.recommended);
  expect(route).toBeDefined();
  if (!route) throw new Error('Missing recommended route fixture');

  const style = createRouteMapStyle(route.geometry);
  const source = style.sources.itinerary;
  expect(source.type).toBe('geojson');
  if (source.type !== 'geojson') throw new Error('Unexpected itinerary source');
  expect(source.data).toMatchObject({
    type: 'FeatureCollection',
    features: [
      { properties: { kind: 'bus' } },
      { properties: { kind: 'walk' } },
      { properties: { kind: 'lightRail' } },
    ],
  });
});

test('active ride markers use the bus leg and its rerouted line', async () => {
  const preview = await listPreviewRoutes('azrieli', { pickupMinutes: 0, dropoff: false });
  const route = preview.routes[0];
  const style = createRouteMapStyle(route.geometry);
  const buses = getSampleRouteBuses(route, style, '66');

  expect(buses).toHaveLength(3);
  expect(buses.every((bus) => bus.busLine === '66')).toBe(true);
  expect(new Set(buses.map((bus) => bus.coordinates.join(','))).size).toBe(buses.length);
});

test('line geometry with fewer than two points is omitted from the map source', () => {
  const line = transitApi.getLine('25');
  const singleStop = line?.stops.map((stop) => stop.coordinates) ?? [];
  expect(singleStop).toHaveLength(1);
  const valid: [number, number][] = [[34.85, 32.09], [34.86, 32.10]];
  const style = createRouteMapStyle([
    { kind: 'bus', coordinates: singleStop },
    { kind: 'lightRail', coordinates: [] },
    { kind: 'walk', path: 'M37 207' },
    { kind: 'lightRail', coordinates: valid, muted: true },
  ]);

  expect(style.sources.itinerary.data.features).toEqual([
    expect.objectContaining({
      properties: expect.objectContaining({ kind: 'lightRail', muted: true }),
      geometry: { type: 'LineString', coordinates: valid },
    }),
  ]);
});

test('omitting a bus path preserves the next leg’s vehicle assignment', async () => {
  const { routes: [route] } = await listPreviewRoutes('azrieli', {});
  const bus = route.legs.find((leg) => leg.kind === 'bus');
  if (!bus) throw new Error('Missing bus leg fixture');
  const twoBuses = { ...route, legs: [bus, { ...bus, line: '66' }] };
  const style = createRouteMapStyle([
    { kind: 'bus', coordinates: [[34.85, 32.09]] },
    { kind: 'bus', coordinates: [[34.86, 32.09], [34.87, 32.10]] },
  ]);

  const buses = getSampleRouteBuses(twoBuses, style);
  expect(buses).toHaveLength(3);
  expect(buses.every(({ busLine }) => busLine === '66')).toBe(true);
});
