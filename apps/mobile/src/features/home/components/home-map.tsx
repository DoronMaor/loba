import { selectedStationScale } from '../lib/station-source';
import { homeMapDefaults, homeStationLayerOrder, lineStationFadeStops, type LineStationFade } from '../lib/home-map-tuning';
import { projectFallback } from '../lib/fallback-projection';
import { markerStyles } from '../lib/marker-styles';
import { colors } from '@/theme/index';
import { iconPaint, iconPaths } from '@/components/icons/icon';
import { StationSign } from '@/components/transit/station-sign';
import { AppText } from '@/components/ui/app-text';
import { mapStopLabel, openFreeMapCenter, openFreeMapZoom } from '../lib/open-free-map-config';
import { memo, useEffect, useState } from 'react';
import { Pressable, StyleSheet, View } from 'react-native';
import Svg, { Circle, Defs, G, LinearGradient, Path, Rect, Stop } from 'react-native-svg';
import { OpenFreeMap } from './open-free-map';

const parks = [
  'M110 82 143 83 178 115 173 139 147 155 121 125 101 112Z',
  'M23 214Q39 191 57 216L72 241 60 265 14 257Z',
  'M273 185Q318 163 311 198L285 224 254 213Z',
  'M0 307 25 320 48 346 43 366 0 374Z',
  'M328 320 372 303 390 319 390 378 362 395 312 373Z',
  'M208 483 224 471Q249 484 257 512L238 520 217 507Z',
  'M0 498 36 504 29 545 0 566Z',
];

const mainRoads = [
  'M-20 139Q85 170 156 192T414 267',
  'M-20 250Q30 251 76 285T170 321Q282 354 410 394',
  'M-22 377Q68 356 158 354T278 304Q334 273 410 213',
  'M-20 462 67 492Q122 501 179 518T410 578',
  'M44 700Q115 570 128 504T160 346Q167 308 195 271T238 183 286-34',
  'M-20 453Q63 365 113 207T203 145Q222 136 255-26',
  'M240 704Q266 567 284 496T321 385Q347 349 414 326',
  'M-15 555Q41 502 84 462T133 437Q158 438 171 395',
  'M-10 581Q50 575 88 586T205 631 414 556',
  'M174 105Q236 132 282 116T414 114',
];

export const IllustratedMap = memo(function IllustratedMap() {
  return (
    <View pointerEvents="none" style={StyleSheet.absoluteFill}>
      <Svg width="100%" height="100%" viewBox="0 0 390 760" preserveAspectRatio="none">
        <Defs>
          <LinearGradient id="map-fade" x1="0%" y1="0%" x2="0%" y2="100%">
            <Stop offset="0%" stopColor={colors.mapBg} stopOpacity={0} />
            <Stop offset="70%" stopColor={colors.mapBg} stopOpacity={0} />
            <Stop offset="100%" stopColor={colors.mapBg} stopOpacity={1} />
          </LinearGradient>
        </Defs>
        <Rect width={390} height={760} fill={colors.mapBg} />
        {parks.map((path) => <Path key={path} d={path} fill={colors.park} />)}
        <G stroke={colors.bgNeutral} strokeWidth={1.45} fill="none">
          {Array.from({ length: 26 }, (_, index) => {
            const x = -100 + index * 25;
            return <Path key={x} d={`M${x} -20q-25 150-72 301t-58 264l-32 238`} />;
          })}
          {Array.from({ length: 31 }, (_, index) => {
            const y = -85 + index * 28;
            return <Path key={y} d={`M-20 ${y}q97 32 174 53t272 80`} />;
          })}
        </G>
        <G fill="none" stroke={colors.surface} strokeWidth={4.6} strokeLinecap="round">
          {mainRoads.map((path) => <Path key={path} d={path} />)}
        </G>
        <Rect width={390} height={760} fill="url(#map-fade)" />
      </Svg>
    </View>
  );
});

import { walkingDash, walkingThreadOpacity, walkingThreadWidth, type createRouteMapStyle } from '@/services/transit/route-map';
import type { MapStop, OpenFreeMapProps } from '../lib/open-free-map-config';

export function MapFallback({ route, stops, center = openFreeMapCenter, zoom = openFreeMapZoom, selectedStopId, anchor, onSelectStop, userLocation, plain = false, transparent = false, fadeStations = false, individualStationSigns = false, stationFade }:
  Pick<OpenFreeMapProps, 'route' | 'stops' | 'center' | 'zoom' | 'selectedStopId' | 'anchor' | 'onSelectStop' | 'userLocation'> & {plain?: boolean; transparent?: boolean; fadeStations?: boolean; individualStationSigns?: boolean; stationFade?: LineStationFade}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  useEffect(() => {
    if (anchor && size.width > 0 && size.height > 0) {
      anchor.onProject(projectFallback(anchor.coordinates, center, zoom, size.width, size.height));
    }
  }, [anchor, center, zoom, size]);

  function project([x, y]: number[]) {
    return projectFallback([x, y], center, zoom, size.width, size.height);
  }
  const dot = userLocation && project(userLocation);
  const segments = route?.sources.itinerary.data.features.map(({ properties, geometry }) => ({
    d: 'M' + geometry.coordinates.map((point) => project(point).join(' ')).join(' L'),
    ...properties,
  })).sort((a,b) => Number(b.muted) - Number(a.muted));
  const stationStops = fadeStations && stops ? [...stops].sort((a, b) =>
    homeStationLayerOrder[a.stationMode ?? 'bus'] - homeStationLayerOrder[b.stationMode ?? 'bus']) : stops;
  return (
    <View testID="map-fallback-frame" pointerEvents="box-none" style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => setSize({ width, height })}>
      {transparent ? null : plain ? <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mapBg }]} /> : <IllustratedMap />}
      {(route || stops?.some(stop => stop.guidance)) && size.width > 0 && (
        <Svg pointerEvents="none" width="100%" height="100%">
          {segments?.filter(segment => !segment.dotted).map(({ d, outlineWidth }, i) => (
            <Path key={i} d={d} stroke={colors.surface} strokeWidth={outlineWidth} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
          {segments?.filter(segment => segment.dotted).map(({ d, color }, i) => (
            <Path key={i} d={d} stroke={color} strokeWidth={walkingThreadWidth} strokeOpacity={walkingThreadOpacity}
              strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
          {segments?.map(({ d, color, width, dotted, opacity }, i) => (
            <Path key={i} d={d} stroke={color} strokeWidth={width} strokeOpacity={opacity} strokeDasharray={dotted ? walkingDash.map(unit => unit * width) : undefined} strokeLinecap="round" strokeLinejoin="round" fill="none" />
          ))}
          {markerStyles(stops).map(({ stop: entry, diameter, iconSize }) => {
            if (!entry.guidance) return null;
            const [x, y] = project(entry.coordinates);
            if (entry.guidance.icon === 'dot') return (
              <Circle key={entry.id} cx={x} cy={y} r={diameter / 2 - 1} fill={colors.surface} stroke={entry.guidance.color} strokeWidth={2} />
            );
            return (
              <G key={entry.id} transform={`translate(${x} ${y})`} accessible={!entry.selectable} accessibilityLabel={entry.name}>
                <Circle r={diameter / 2 - 1} fill={entry.guidance.color} stroke={colors.surface} strokeWidth={2} />
                <Path transform={`translate(${-iconSize / 2} ${-iconSize / 2}) scale(${iconSize / 32})`} d={iconPaths[entry.guidance.icon]}
                  {...iconPaint(entry.guidance.icon, colors.surface)} strokeWidth={2.4} strokeLinecap="round" strokeLinejoin="round" />
              </G>
            );
          })}
        </Svg>
      )}
      {dot && size.width > 0 && size.height > 0 && dot[0] >= 0 && dot[0] <= size.width && dot[1] >= 0 && dot[1] <= size.height && (
        <View accessible accessibilityLabel="Your current location" pointerEvents="none"
          style={[fallbackStyles.dot, { left: dot[0] - 9, top: dot[1] - 9 }]} />
      )}
      {size.width > 0 && size.height > 0 && stops?.map(entry => {
        if (!entry.selectable) return null;
        const [x, y] = project(entry.coordinates);
        if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
        const selected = selectedStopId === entry.id;
        return (
          <Pressable key={entry.id} accessibilityRole={onSelectStop ? 'button' : 'image'} accessibilityLabel={mapStopLabel(entry)}
            accessibilityState={{ selected }} onPress={onSelectStop ? () => onSelectStop(entry.id) : undefined}
            style={[fallbackStyles.station, { left: x - 22, top: y - 22 }]}>
            {entry.busLine && <View style={[fallbackStyles.vehicle, {
              backgroundColor: entry.guidance?.color ?? colors.bus,
              borderColor: selected ? colors.dark : colors.surface,
            }]}><AppText style={fallbackStyles.vehicleLine}>{entry.busLine}</AppText></View>}
          </Pressable>
        );
      })}
      {(!route || individualStationSigns) && size.width > 0 && size.height > 0 && stationStops?.map((entry) => {
        if (!entry.stationMode || entry.guidance) return null;
        const { trainFadeOutZoom, trainZoom, lightRailFadeOutZoom, lightRailZoom, busFadeOutZoom, busZoom } = homeMapDefaults;
        const [hidden, visible] = entry.stationMode === 'train' ? [trainFadeOutZoom, trainZoom]
          : entry.stationMode === 'lightRail' ? [lightRailFadeOutZoom, lightRailZoom] : [busFadeOutZoom, busZoom];
        const selected = selectedStopId === entry.id;
        const fade = stationFade && lineStationFadeStops(stationFade);
        const showDot = fade && !selected && zoom < fade.signFull;
        const opacity = fadeStations ? Math.max(0, Math.min(1, (zoom - hidden) / (visible - hidden)))
          : fade && !selected ? Math.max(0, Math.min(1, (zoom - fade.dotStart) / (fade.dotFull - fade.dotStart))) : 1;
        if (opacity === 0) return null;
        const [x, y] = project(entry.coordinates);
        if (x < 0 || x > size.width || y < 0 || y > size.height) return null;
        return (
          <Pressable key={entry.id} accessibilityRole={onSelectStop ? "button" : "image"} accessibilityLabel={mapStopLabel(entry)}
            accessibilityState={{ selected }} onPress={onSelectStop ? () => onSelectStop(entry.id) : undefined}
            style={[fallbackStyles.station, { left: x - 22, top: y - 22 },
              selected && fallbackStyles.selected, {opacity}]}>
            {showDot ? <View style={fallbackStyles.stationDot} />
              : <StationSign mode={entry.stationMode} size={Math.round((fadeStations || individualStationSigns ? 35 : 32) * (selected ? selectedStationScale : 1))} />}
          </Pressable>
        );
      })}
    </View>
  );
}

const fallbackStyles = StyleSheet.create({
  dot: { position: 'absolute', width: 18, height: 18, borderRadius: 9, borderWidth: 2, borderColor: colors.white, backgroundColor: colors.brandGreen },
  station: { position: 'absolute', width: 44, height: 44, alignItems: 'center', justifyContent: 'center', borderRadius: 9 },
  stationDot: {width: 9, height: 9, borderRadius: 5, borderWidth: 1.5, borderColor: colors.inkMuted, backgroundColor: colors.white},
  selected: { borderColor: colors.ink, borderWidth: 2 },
  vehicle: { minWidth: 30, paddingHorizontal: 3, paddingVertical: 2, borderRadius: 12, borderWidth: 2, alignItems: 'center' },
  vehicleLine: { color: colors.surface, fontSize: 11, fontWeight: '700' },
});

export const HomeMap = memo(function HomeMap({
  paused = false,
  plainFallback = false,
  fullScreenSurface = false,
  contentInset,
  attribution = true,
  interactive = true,
  individualStationSigns,
  stationFade,
  center,
  zoom,
  route,
  stops,
  selectedStopId,
  anchor,
  onSelectStop,
  userLocation,
  showHeading,
  onPress,
  cameraMode,
  animateCamera,
  recenterKey,
  onExplore,
  onViewportSettled,
  onMapRotated,
  northResetKey,
}: {
  paused?: boolean;
  plainFallback?: boolean;
  fullScreenSurface?: boolean;
  contentInset?: OpenFreeMapProps['contentInset'];
  attribution?: boolean;
  interactive?: boolean;
  individualStationSigns?: boolean;
  stationFade?: LineStationFade;
  center?: [number, number];
  zoom?: number;
  route?: ReturnType<typeof createRouteMapStyle>;
  stops?: readonly MapStop[];
  selectedStopId?: string;
  anchor?: OpenFreeMapProps['anchor'];
  onSelectStop?: (id: string) => void;
  userLocation?: [number, number];
  showHeading?: boolean;
  onPress?: () => void;
  cameraMode?: OpenFreeMapProps['cameraMode'];
  animateCamera?: boolean;
  recenterKey?: number;
  onExplore?: () => void;
  onViewportSettled?: OpenFreeMapProps['onViewportSettled'];
  onMapRotated?: OpenFreeMapProps['onMapRotated'];
  northResetKey?: number;
}) {
  return (
    <View pointerEvents={interactive ? 'auto' : 'none'} style={StyleSheet.absoluteFill}>
      <OpenFreeMap
        paused={paused}
        fullScreenSurface={fullScreenSurface}
        contentInset={contentInset}
        interactive={interactive}
        individualStationSigns={individualStationSigns}
        stationFade={stationFade}
        center={center}
        zoom={zoom}
        route={route}
        attribution={attribution}
        stops={stops}
        selectedStopId={selectedStopId}
        anchor={anchor}
        onSelectStop={onSelectStop}
        userLocation={userLocation}
        showHeading={showHeading}
        onPress={onPress}
        cameraMode={cameraMode}
        animateCamera={animateCamera}
        recenterKey={recenterKey}
        onExplore={onExplore}
        onViewportSettled={onViewportSettled}
        onMapRotated={onMapRotated}
        northResetKey={northResetKey}
        fallback={<MapFallback individualStationSigns={individualStationSigns} stationFade={stationFade} fadeStations={!!onViewportSettled} plain={plainFallback} userLocation={userLocation} route={route} stops={stops} center={center} zoom={zoom} selectedStopId={selectedStopId} anchor={anchor}
          onSelectStop={interactive ? onSelectStop : undefined} />}
      />
    </View>
  );
});
