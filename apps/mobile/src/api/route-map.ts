import type { StyleSpecification } from 'maplibre-gl';
import type { PreviewRoute } from './planning';

export const routeMapCenter: [number, number] = [34.8113, 31.8928];
export const routeMapZoom = 13;

export function createRouteMapStyle(geometry: PreviewRoute['geometry']) {
  function toCoordinates(path: string): [number, number][] {
    const points = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    return Array.from({ length: Math.floor(points.length / 2) }, (_, index) => [
      routeMapCenter[0] + (points[index * 2] - 180) * 0.000089,
      routeMapCenter[1] - (points[index * 2 + 1] - 140) * 0.000071,
    ]);
  }

  const streets = ['M-200 78 550 205', 'M-200 220 540 32', 'M39 -200 112 490', 'M205 -200 281 480', 'M307 -180 260 440', 'M-200 310 540 170'];
  return {
    version: 8,
    sources: {
      streets: { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: streets.map((path) => ({ type: 'Feature', properties: {}, geometry: { type: 'LineString', coordinates: toCoordinates(path) } })),
      } },
      itinerary: { type: 'geojson', data: {
        type: 'FeatureCollection',
        features: geometry.map(({ path, kind }) => ({ type: 'Feature', properties: { kind }, geometry: { type: 'LineString', coordinates: toCoordinates(path) } })),
      } },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#e3e8de' } },
      { id: 'streets', type: 'line', source: 'streets', paint: { 'line-color': '#fff', 'line-width': 7 } },
      {
        id: 'route', type: 'line', source: 'itinerary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': 4, 'line-color': ['match', ['get', 'kind'], 'rail', '#ad2847', 'walk', '#686f68', '#3566ae'] },
      },
    ],
  } satisfies StyleSpecification;
}
