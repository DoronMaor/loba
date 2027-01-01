import { recoverableStorage } from '@/lib/storage/recoverable-storage';
import type { StopBounds } from '@/services/api/backend-client';
import { transportLabels, type TransportMode } from '@/services/transit/transport-mode';
import type { ExpressionSpecification, StyleSpecification } from '@maplibre/maplibre-gl-style-spec';
import { themes, type AppColorScheme } from '@/theme/index';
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
  onViewportChange?: (bounds: StopBounds, zoom: number, center: [number, number]) => void;
  onMapReady?: () => void;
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
export const homeStopDetailZoom = 14.5;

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

// Positron can combine Latin and non-Latin names in one label.
const placeNames: ExpressionSpecification = ['downcase', ['concat',
  ...['name', 'name:latin', 'name:nonlatin', 'name_en', 'name:en', 'name_he', 'name:he']
    .flatMap(key => [['get', key] as ExpressionSpecification, ' ']),
]];
const excludedPlaceTerms = [
  'palestin', 'palæstin', 'palaestin', 'פלסטין', 'פלסטינ', 'פלשתין', 'פלשתינ',
  'פלסתין', 'פלסתינ', 'פלשטין', 'פלשטינ',
];
const placeNameFilter: ExpressionSpecification = ['let', 'names', placeNames, ['!', ['any',
  ...excludedPlaceTerms.map((term): ExpressionSpecification => ['in', term, ['var', 'names']]),
]]];

// Positron currently leaves the opposite side untagged along this line.
const keepBoundary: ExpressionSpecification = ['!', ['all',
  ['==', ['get', 'admin_level'], 2],
  ['any', ...['l', 'r'].map((side): ExpressionSpecification => ['all',
    ['==', ['get', 'adm0_' + side], 'ISR'],
    ['match', ['coalesce', ['get', side === 'l' ? 'adm0_r' : 'adm0_l'], ''], ['', 'PSE'], true, false],
  ])],
]];

function bilingualName(separator: string): ExpressionSpecification {
  return ['let',
    'en', ['coalesce', ['get', 'name:en'], ['get', 'name_en'], ''],
    'he', ['coalesce', ['get', 'name:he'], ['get', 'name_he'],
      ''],
    ['case',
      ['==', ['var', 'he'], ''], ['var', 'en'],
      ['any', ['==', ['var', 'en'], ''], ['==', ['var', 'en'], ['var', 'he']]], ['var', 'he'],
      ['concat', ['var', 'he'], separator, ['var', 'en']],
    ],
  ];
}

function applyLobaPalette(layer: BaseLayer, colors: typeof themes.light.colors): BaseLayer {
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
    if (layer['source-layer'] === 'boundary') {
      layer = { ...layer, filter: ['all', (layer.filter as ExpressionSpecification | undefined) ?? true, keepBoundary] };
    }
    return { ...layer, paint: { ...layer.paint, 'line-color': colors.mapLine } };
  }
  if (layer.type === 'symbol') {
    const id = layer.id.toLowerCase();
    const isMajorLabel = /place|city|town|village|country/.test(id);
    const field = layer.layout?.['text-field'];
    if (field && JSON.stringify(field).includes('"name')) {
      layer = { ...layer, layout: { ...layer.layout, 'text-field': bilingualName(isMajorLabel ? '\n' : ' ') } };
    }
    if (layer['source-layer'] === 'place') {
      layer = {
        ...layer,
        filter: ['all', (layer.filter as ExpressionSpecification | undefined) ?? true,
          ...(id.startsWith('label_country_') ? [['!=', ['get', 'iso_a2'], 'PS'] as ExpressionSpecification] : []),
          placeNameFilter,
        ],
      };
    }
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

export function themeBasemap(style: StyleSpecification, scheme: AppColorScheme = 'light'): StyleSpecification {
  const { colors } = themes[scheme];
  return { ...style, layers: style.layers.filter(visibleLayer).map(layer => applyLobaPalette(withDetailZoom(layer), colors)) };
}

const BASEMAP_CACHE_TTL_MS = 24 * 60 * 60 * 1000;
const basemapStorage = recoverableStorage('openfreemap-positron-style');

type CachedBasemap = {
  fetchedAt: number;
  etag?: string;
  style: StyleSpecification;
};

async function readCachedBasemap(): Promise<CachedBasemap | undefined> {
  try {
    const raw = await basemapStorage.read();
    if (!raw) return undefined;
    const parsed = JSON.parse(raw) as Partial<CachedBasemap>;
    if (
      typeof parsed.fetchedAt === 'number' &&
      parsed.style &&
      Array.isArray(parsed.style.layers)
    ) {
      return {
        fetchedAt: parsed.fetchedAt,
        etag: typeof parsed.etag === 'string' ? parsed.etag : undefined,
        style: parsed.style,
      };
    }
  } catch {
    // Missing or unreadable cache simply falls back to a network fetch.
  }
  return undefined;
}

async function writeCachedBasemap(entry: CachedBasemap): Promise<void> {
  try {
    await basemapStorage.write(JSON.stringify(entry));
  } catch {
    // Cache persistence is best-effort.
  }
}

async function fetchBaseMapStyle(): Promise<StyleSpecification> {
  const cached = await readCachedBasemap();
  if (cached && Date.now() - cached.fetchedAt < BASEMAP_CACHE_TTL_MS) {
    return cached.style;
  }
  try {
    const headers: Record<string, string> = {};
    if (cached?.etag) headers['If-None-Match'] = cached.etag;
    const response = await fetch(openFreeMapStyle, Object.keys(headers).length ? { headers } : undefined);
    if (response.status === 304 && cached) {
      void writeCachedBasemap({ ...cached, fetchedAt: Date.now() });
      return cached.style;
    }
    if (!response.ok) throw new Error('Basemap unavailable');
    const style = (await response.json()) as StyleSpecification;
    const etag = response.headers?.get?.('etag') ?? undefined;
    void writeCachedBasemap({ fetchedAt: Date.now(), etag, style });
    return style;
  } catch (error) {
    if (cached) return cached.style;
    throw error;
  }
}

let baseStyle: Promise<StyleSpecification> | undefined;
const themedStyles: Partial<Record<AppColorScheme, Promise<StyleSpecification>>> = {};

export function getThemedMapStyle(scheme: AppColorScheme = 'light') {
  baseStyle ??= fetchBaseMapStyle().catch(error => {
    baseStyle = undefined;
    throw error;
  });
  return themedStyles[scheme] ??= baseStyle.then(style => themeBasemap(style, scheme)).catch(error => {
    delete themedStyles[scheme];
    if (Object.keys(themedStyles).length === 0) baseStyle = undefined;
    throw error;
  });
}

const nativeStyles = new WeakMap<StyleSpecification, string>();

/** MapLibre Native consumes JSON; serialize once per successful style load across map mounts. */
export async function getNativeThemedMapStyle(scheme: AppColorScheme = 'light') {
  const style = await getThemedMapStyle(scheme);
  let serialized = nativeStyles.get(style);
  if (serialized === undefined) {
    serialized = JSON.stringify(style);
    nativeStyles.set(style, serialized);
  }
  return serialized;
}
