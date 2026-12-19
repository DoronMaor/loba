import type { StyleSpecification } from 'maplibre-gl';
import type { PreviewRoute } from './planning';
import { transitApi } from './transit';

export const routeColors = {
  rail: '#bd2147', footpath: '#008348', private: '#383e42', walk: '#686f68', bus: '#205fc4',
};

export const routeMapCenter: [number, number] = [34.8113, 31.8928];
export const routeMapZoom = 13;

export function getSampleRouteBuses(route: PreviewRoute, mapStyle: ReturnType<typeof createRouteMapStyle>, activeLine?: string) {
  const busLines = route.legs.flatMap((leg) => leg.kind === 'bus' && 'line' in leg ? [leg.line] : []);
  const busPaths = mapStyle.sources.itinerary.data.features.filter((feature) => feature.properties.kind === 'bus');
  return busLines.flatMap((legLine, legIndex) => {
    const line = legIndex === 0 ? activeLine ?? legLine : legLine;
    const path = busPaths[legIndex]?.geometry.coordinates;
    if (!path || path.length < 2) return [];
    const vehicles = transitApi.getLine(line)?.vehicles ?? [];
    return vehicles.map((vehicle, index) => {
      const progress = ((index + 1) / (vehicles.length + 1)) * (path.length - 1);
      const segment = Math.floor(progress);
      const fraction = progress - segment;
      const [x, y] = path[segment];
      const [nextX, nextY] = path[segment + 1];
      return {
        id: `ride-bus-${legIndex}-${vehicle.id}`,
        name: `Sample bus ${line}, vehicle ${vehicle.id}`,
        busLine: line,
        coordinates: [x + (nextX - x) * fraction, y + (nextY - y) * fraction] as [number, number],
      };
    });
  });
}

export function createRouteMapStyle(geometry: (PreviewRoute['geometry'][number] | { kind: 'walk' | 'footpath' | 'bus' | 'rail' | 'private'; coordinates: [number, number][]; muted?: boolean })[]) {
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
        features: geometry.map((leg) => ({ type: 'Feature', properties: { kind: leg.kind, muted: 'muted' in leg && leg.muted === true }, geometry: { type: 'LineString', coordinates: 'coordinates' in leg ? leg.coordinates : toCoordinates(leg.path) } })),
      } },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': '#e3e8de' } },
      { id: 'streets', type: 'line', source: 'streets', paint: { 'line-color': '#fff', 'line-width': 7 } },
      {
        id: 'route-outline', type: 'line', source: 'itinerary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': ['case', ['get', 'muted'], 9, 13], 'line-color': '#ffffff' },
      },
      {
        id: 'route', type: 'line', source: 'itinerary',
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': ['case', ['get', 'muted'], 5, 8],
          'line-opacity': ['case', ['get', 'muted'], 0.78, 1],
          'line-color': ['match', ['get', 'kind'], 'rail', routeColors.rail, 'footpath', routeColors.footpath, 'private', routeColors.private, 'walk', routeColors.walk, routeColors.bus],
        },
      },
    ],
  } satisfies StyleSpecification;
}
