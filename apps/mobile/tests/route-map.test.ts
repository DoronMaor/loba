import { listPreviewRoutes } from '../src/api/planning';
import { createRouteMapStyle } from '../src/api/route-map';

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
