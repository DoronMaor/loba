import { transportLabels, type TransportMode } from '@/api/transport-mode';
import type { ReactNode } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import { colors } from '@/theme';
import type { createRouteMapStyle } from '@/api/route-map';

export type MapStop = {
  id: string;
  name: string;
  coordinates: [number, number];
  busLine?: string;
  stationMode?: TransportMode;
  guidance?: { icon: 'walk' | 'swap' | 'car' | 'pin' | 'bus' | 'train' | 'lightRail' | 'check' | 'home' | 'work' | 'flag' | 'dot'; label: string; color: string };
};

export function mapStopLabel({ name, guidance, busLine, stationMode }: MapStop) {
  if (guidance || busLine) return name;
  return stationMode ? `${transportLabels[stationMode]} stop · ${name}` : `Stop near ${name}`;
}

export type OpenFreeMapProps = {
  paused?: boolean;
  fallback?: ReactNode;
  interactive?: boolean;
  attribution?: boolean;
  center?: [number, number];
  zoom?: number;
  route?: ReturnType<typeof createRouteMapStyle>;
  stops?: readonly MapStop[];
  selectedStopId?: string;
  onSelectStop?: (id: string) => void;
  userLocation?: [number, number];
  showHeading?: boolean;
  onPress?: () => void;
  onPickerCenter?: (point?: [number, number]) => void;
  onExplore?: () => void;
  cameraMode?: import('./location-motion').FollowMode;
  animateCamera?: boolean;
  recenterKey?: number;
};

export const openFreeMapStyle = 'https://tiles.openfreemap.org/styles/positron';
export const openFreeMapCenter: [number, number] = [34.8113, 31.8928];
export const openFreeMapZoom = 13;

let themedStyle: Promise<StyleSpecification | string> | undefined;

export function getThemedMapStyle() {
  themedStyle ??= fetch(openFreeMapStyle).then(async (response) => {
    if (!response.ok) throw new Error('Basemap unavailable');
    const style: StyleSpecification = await response.json();
    return {
      ...style,
      layers: style.layers.map((layer) => {
        if (layer.type === 'background') {
          return { ...layer, paint: { ...layer.paint, 'background-color': colors.mapBg } };
        }
        if (layer.type === 'fill') {
          const id = layer.id.toLowerCase();
          const color = /park|wood|forest|grass|garden/.test(id) ? colors.park
            : /water/.test(id) ? colors.water
            : /building/.test(id) ? colors.building
            : colors.land;
          return {
            ...layer,
            paint: {
              ...layer.paint,
              'fill-color': color,
              'fill-outline-color': color,
              ...(/building/.test(id) ? { 'fill-opacity': 0.85 } : {}),
            },
          };
        }
        if (layer.type === 'fill-extrusion') {
          return { ...layer, paint: { ...layer.paint, 'fill-extrusion-color': colors.building } };
        }
        if (layer.type === 'circle') {
          return { ...layer, paint: { ...layer.paint, 'circle-color': colors.mapLine, 'circle-stroke-color': colors.surface } };
        }
        if (layer.type === 'line' && 'source-layer' in layer && layer['source-layer'] === 'transportation') {
          const id = layer.id.toLowerCase();
          if (/rail|transit/.test(id)) {
            return { ...layer, paint: { ...layer.paint, 'line-color': colors.mapLine } };
          }
          const isCasing = /casing|outline/.test(id);
          const isMajor = /motorway|trunk|primary/.test(id);
          const isSecondary = /secondary|tertiary/.test(id);
          const lineColor = isCasing
            ? colors.roadEdge
            : (isMajor || isSecondary ? colors.surface : colors.bgNeutral);
          return { ...layer, paint: { ...layer.paint, 'line-color': lineColor } };
        }
        if (layer.type === 'line') {
          return { ...layer, paint: { ...layer.paint, 'line-color': colors.mapLine } };
        }
        if (layer.type === 'symbol') {
          const id = layer.id.toLowerCase();
          const isMajorLabel = /place|city|town|village|country/.test(id);
          return {
            ...layer,
            paint: {
              ...layer.paint,
              ...(/poi|amenity/.test(id) ? { 'icon-opacity': 0 } : {}),
              'text-color': isMajorLabel ? colors.ink : colors.inkMuted,
              'text-halo-color': colors.surface,
              'text-halo-width': 1.5,
            },
          };
        }
        return layer;
      }),
    } satisfies StyleSpecification;
  }).catch(() => {
    themedStyle = undefined;
    return openFreeMapStyle;
  });
  return themedStyle;
}
