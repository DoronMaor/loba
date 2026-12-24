import { transportColors, type TransportMode } from '@/services/transit/transport-mode';
import { colors } from '@/theme/index';
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import type { PreviewRoute } from '../planning/planning';
import { transitApi } from './transit';

export const routeColors = {
  ...transportColors, footpath: colors.inkSubtle, private: colors.ink, walk: colors.inkSubtle,
};

export const walkingThreadWidth = 1.5;
export const walkingThreadOpacity = 0.56;
export const walkingDash: [number, number] = [0.1, 2.15];

export const routeMapCenter: [number, number] = [34.8113, 31.8928];
export const routeMapZoom = 13;

export function getSampleRouteBuses(route: PreviewRoute, mapStyle: ReturnType<typeof createRouteMapStyle>, activeLine?: string) {
  const busLines = route.legs.flatMap((leg) => leg.kind === 'bus' && 'line' in leg ? [leg.line] : []);
  const busPaths = new Map(mapStyle.sources.itinerary.data.features.map((feature) =>
    [feature.properties.busIndex, feature.geometry.coordinates] as const));
  return busLines.flatMap((legLine, legIndex) => {
    const line = legIndex === 0 ? activeLine ?? legLine : legLine;
    const path = busPaths.get(legIndex);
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
        name: `Simulated bus ${line}, vehicle ${vehicle.id}`,
        busLine: line,
        coordinates: [x + (nextX - x) * fraction, y + (nextY - y) * fraction] as [number, number],
      };
    });
  });
}

export function createRouteMapStyle(geometry: (PreviewRoute['geometry'][number] | { kind: 'walk' | 'footpath' | TransportMode | 'private'; coordinates: [number, number][]; muted?: boolean })[]) {
  function toCoordinates(path: string): [number, number][] {
    const points = (path.match(/-?\d+(?:\.\d+)?/g) ?? []).map(Number);
    return Array.from({ length: Math.floor(points.length / 2) }, (_, index) => [
      routeMapCenter[0] + (points[index * 2] - 180) * 0.000089,
      routeMapCenter[1] - (points[index * 2 + 1] - 140) * 0.000071,
    ]);
  }

  let nextBusIndex = 0;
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
        features: geometry.flatMap((leg) => {
          const busIndex = leg.kind === 'bus' ? nextBusIndex++ : undefined;
          const coordinates = 'coordinates' in leg ? leg.coordinates : toCoordinates(leg.path);
          if (coordinates.length < 2) return [];
          const muted = 'muted' in leg && leg.muted === true;
          const dotted = leg.kind === 'walk' || leg.kind === 'footpath';
          const width = dotted ? (muted ? 3 : 4) : (muted ? 5 : 8);
          return {
            type: 'Feature' as const,
            properties: {
              kind: leg.kind, muted, ...(busIndex === undefined ? {} : { busIndex }),
              dotted, color: routeColors[leg.kind], opacity: muted ? 0.75 : 1,
              width, outlineWidth: dotted ? 0 : width + 2,
            },
            geometry: { type: 'LineString' as const, coordinates },
          };
        }),
      } },
    },
    layers: [
      { id: 'background', type: 'background', paint: { 'background-color': colors.mapBg } },
      { id: 'streets', type: 'line', source: 'streets', paint: { 'line-color': colors.surface, 'line-width': 7 } },
      {
        id: 'route-outline', type: 'line', source: 'itinerary',
        filter: ['==', ['get', 'dotted'], false],
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['case', ['==', ['get', 'muted'], true], 0, 1] },
        paint: { 'line-width': ['get', 'outlineWidth'], 'line-color': colors.surface },
      },
      {
        id: 'route', type: 'line', source: 'itinerary',
        filter: ['==', ['get', 'dotted'], false],
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['case', ['==', ['get', 'muted'], true], 0, 1] },
        paint: {
          'line-width': ['get', 'width'],
          'line-color': ['get', 'color'],
          'line-opacity': ['get', 'opacity'],
        },
      },
      {
        id: 'route-walking-thread', type: 'line', source: 'itinerary',
        filter: ['==', ['get', 'dotted'], true],
        layout: { 'line-cap': 'round', 'line-join': 'round' },
        paint: { 'line-width': walkingThreadWidth, 'line-color': ['get', 'color'], 'line-opacity': walkingThreadOpacity },
      },
      {
        id: 'route-walking', type: 'line', source: 'itinerary',
        filter: ['==', ['get', 'dotted'], true],
        layout: { 'line-cap': 'round', 'line-join': 'round', 'line-sort-key': ['case', ['==', ['get', 'muted'], true], 0, 1] },
        paint: {
          'line-width': ['get', 'width'], 'line-color': ['get', 'color'],
          'line-opacity': ['get', 'opacity'], 'line-dasharray': walkingDash,
        },
      },
    ],
  } satisfies StyleSpecification;
}
