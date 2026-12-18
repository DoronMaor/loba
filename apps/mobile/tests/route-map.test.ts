import { listPreviewRoutes } from '../src/api/planning';
import { createRouteMapStyle, getSampleRouteBuses } from '../src/api/route-map';

test('the selected itinerary supplies the geometry for the offline map', async () => {
  const preview = await listPreviewRoutes('azrieli', { pickupMinutes: 0, dropoff: false });
  const route = preview.routes.find((candidate) => candidate.id === 'recommended');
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
      { properties: { kind: 'rail' } },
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
