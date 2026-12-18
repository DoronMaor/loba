import type { ReactNode } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import { colors } from '@/theme';
import type { createRouteMapStyle } from '@/api/route-map';

export type MapStop = {
  id: string;
  name: string;
  coordinates: [number, number];
  busLine?: string;
};

export type OpenFreeMapProps = {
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
          const color = /park|wood|forest|grass|garden/.test(id) ? '#beddb0'
            : /water/.test(id) ? '#b7d6d5'
            : /building/.test(id) ? '#d6dfd0'
            : /residential|landuse/.test(id) ? '#e2e7dd'
            : undefined;
          if (color) {
            return {
              ...layer,
              paint: {
                ...layer.paint,
                'fill-color': color,
                ...(/building/.test(id) ? { 'fill-opacity': 0.85 } : {}),
              },
            };
          }
        }
        if (layer.type === 'line' && 'source-layer' in layer && layer['source-layer'] === 'transportation') {
          const id = layer.id.toLowerCase();
          if (/rail|transit/.test(id)) {
            return { ...layer, paint: { ...layer.paint, 'line-color': '#b4c2b7' } };
          }
          const isCasing = /casing|outline/.test(id);
          const isMajor = /motorway|trunk|primary/.test(id);
          const isSecondary = /secondary|tertiary/.test(id);
          const lineColor = isCasing
            ? (isMajor ? '#c8d4c4' : '#d5ded2')
            : (isMajor ? '#ffffff' : isSecondary ? '#fafcf7' : '#f3f6ef');
          return { ...layer, paint: { ...layer.paint, 'line-color': lineColor } };
        }
        if (layer.type === 'symbol') {
          const id = layer.id.toLowerCase();
          const isMajorLabel = /place|city|town|village|country/.test(id);
          return {
            ...layer,
            paint: {
              ...layer.paint,
              'text-color': isMajorLabel ? '#213329' : '#465a4e',
              'text-halo-color': '#f6f8f3',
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
