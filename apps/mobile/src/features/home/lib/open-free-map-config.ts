import type { StopBounds } from '@/services/api/backend-client';
import { transportLabels, type TransportMode } from '@/services/transit/transport-mode';
import type { ReactNode } from 'react';
import type { StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { colors } from '@/theme/index';
import type { createRouteMapStyle } from '@/services/transit/route-map';

export type MapStop = {
  id: string;
  name: string;
  coordinates: [number, number];
  busLine?: string;
  stationMode?: TransportMode;
  clusterCount?: number;
  accessibilityLabel?: string;
  selectable?: boolean;
  guidance?: { icon: 'walk' | 'swap' | 'car' | 'pin' | 'bus' | 'train' | 'lightRail' | 'check' | 'home' | 'work' | 'flag' | 'dot'; label: string; color: string };
};

export function mapStopLabel({ name, guidance, busLine, stationMode, selectable, accessibilityLabel }: MapStop) {
  if (accessibilityLabel) return accessibilityLabel;
  if (selectable && guidance) return guidance.label;
  if (guidance || busLine) return name;
  return stationMode ? `${transportLabels[stationMode]} stop · ${name}` : `Stop near ${name}`;
}

export type MapAnchor = {
  coordinates: [number, number];
  onProject: (point: [number, number]) => void;
};

export type OpenFreeMapProps = {
  /** Only use outside a retained, rounded or sheet-transformed native container. */
  fullScreenSurface?: boolean;
  contentInset?: {top:number;bottom:number;left:number;right:number};
  paused?: boolean;
  fallback?: ReactNode;
  interactive?: boolean;
  individualStationSigns?: boolean;
  stationFade?: import('./home-map-tuning').LineStationFade;
  attribution?: boolean;
  center?: [number, number];
  zoom?: number;
  route?: ReturnType<typeof createRouteMapStyle>;
  stops?: readonly MapStop[];
  selectedStopId?: string;
  anchor?: MapAnchor;
  onSelectStop?: (id: string) => void;
  userLocation?: [number, number];
  showHeading?: boolean;
  onPress?: () => void;
  onPickerCenter?: (point?: [number, number]) => void;
  onExplore?: () => void;
  onViewportSettled?: (bounds: StopBounds, zoom: number, center: [number, number]) => void;
  onMapRotated?: (rotated: boolean) => void;
  northResetKey?: number;
  cameraMode?: import('../hooks/use-map-camera-motion').CameraMode;
  animateCamera?: boolean;
  recenterKey?: number;
};

export const openFreeMapStyle = 'https://tiles.openfreemap.org/styles/positron';
export const openFreeMapCenter: [number, number] = [34.8113, 31.8928];
export const openFreeMapZoom = 13;
export const homeTrainDetailZoom = 6.5;
export const homeLightRailDetailZoom = 11.5;
export const homeStopDetailZoom = 13.5;

type BaseLayer = StyleSpecification['layers'][number];

// Only tighten known OpenFreeMap Positron detail layers. Keep the provider's
// ordering, stricter zoom limits, localized labels, major roads and all rail.
// In particular, avoid using a substring match on “poi”: it also matches “point”.
function isPoi(layer: BaseLayer) {
  return /(?:^|[-_])(?:pois?|amenity|amenities)(?:$|[-_])/i.test(layer.id);
}

function visibleLayer(layer: BaseLayer) {
  if (layer.type !== 'symbol' || !isPoi(layer)) return true;
  // The theme suppresses POI icons. If that was the only visible content,
  // omit the layer entirely rather than computing placement for invisible icons.
  // Keep text, including data-driven/localized station and landmark names.
  const label = layer.layout?.['text-field'];
  return label !== undefined && label !== '' && layer.paint?.['text-opacity'] !== 0;
}

function withDetailZoom(layer: BaseLayer): BaseLayer {
  if (!('source' in layer) || layer.source !== 'openmaptiles' || !('source-layer' in layer)) return layer;
  let floor: number;
  if (layer.id === 'building' && layer.type === 'fill' && layer['source-layer'] === 'building') floor = 14;
  else if (layer.id === 'highway_minor' && layer.type === 'line' && layer['source-layer'] === 'transportation') floor = 11;
  else if (layer.id === 'highway_path' && layer.type === 'line' && layer['source-layer'] === 'transportation') floor = 13;
  else if (layer.id === 'aeroway-area' && layer.type === 'fill' && layer['source-layer'] === 'aeroway') floor = 13;
  else return layer;
  // Preserve narrower ranges if the upstream style changes.
  if ((layer.minzoom ?? 0) >= floor || (layer.maxzoom !== undefined && layer.maxzoom <= floor)) return layer;
  return { ...layer, minzoom: floor };
}

function applyLobaPalette(layer: BaseLayer): BaseLayer {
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
        ...(isPoi(layer) ? { 'icon-opacity': 0 } : {}),
        'text-color': isMajorLabel ? colors.ink : colors.inkMuted,
        'text-halo-color': colors.surface,
        'text-halo-width': 1.5,
      },
    };
  }
  return layer;
}

export function themeBasemap(style: StyleSpecification): StyleSpecification {
  return { ...style, layers: style.layers.filter(visibleLayer).map(layer => applyLobaPalette(withDetailZoom(layer))) };
}

let themedStyle: Promise<StyleSpecification | string> | undefined;

export function getThemedMapStyle() {
  themedStyle ??= fetch(openFreeMapStyle).then(async (response) => {
    if (!response.ok) throw new Error('Basemap unavailable');
    return themeBasemap(await response.json());
  }).catch(() => {
    themedStyle = undefined;
    return openFreeMapStyle;
  });
  return themedStyle;
}

const nativeStyles = new WeakMap<StyleSpecification, string>();

/** MapLibre Native consumes JSON; serialize once per successful style load across map mounts. */
export async function getNativeThemedMapStyle() {
  const style = await getThemedMapStyle();
  if (typeof style === 'string') return style; // URL fallback is retryable; never cache it here.
  let serialized = nativeStyles.get(style);
  if (serialized === undefined) {
    serialized = JSON.stringify(style);
    nativeStyles.set(style, serialized);
  }
  return serialized;
}
