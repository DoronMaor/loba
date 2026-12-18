import type { ReactNode } from 'react';
import type { StyleSpecification } from 'maplibre-gl';
import type { createRouteMapStyle } from '@/api/route-map';

export type MapStop = {
  id: string;
  name: string;
  coordinates: [number, number];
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
  heading?: number;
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
          return { ...layer, paint: { ...layer.paint, 'background-color': '#e5e9e0' } };
        }
        if (layer.type === 'fill') {
          const id = layer.id.toLowerCase();
          const color = /park|wood|forest|grass|garden/.test(id) ? '#c6e2b8'
            : /water/.test(id) ? '#c2dbda'
            : /building/.test(id) ? '#dce3d7'
            : /residential|landuse/.test(id) ? '#e3e8df'
            : undefined;
          if (color) return { ...layer, paint: { ...layer.paint, 'fill-color': color } };
        }
        if (layer.type === 'line' && 'source-layer' in layer && layer['source-layer'] === 'transportation') {
          return { ...layer, paint: { ...layer.paint, 'line-color': /casing|outline/.test(layer.id) ? '#d7dfd4' : '#fcfdf9' } };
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
