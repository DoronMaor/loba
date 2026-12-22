import { useMapRenderBudget } from './use-map-render-budget';
import Reanimated, { cancelAnimation, Easing as MotionEasing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { distanceMeters, fixDuration, type MapPoint } from './location-motion';
import { useMapCameraMotion, type CameraMove } from './use-map-camera-motion';
import { typeSize, typeWeight } from '@/theme/typography';
import { mapStopLabel } from './open-free-map-config';
import { NativeStationSymbols, useStationScreenReader } from './native-station-symbols';
import { createStationPartition } from './station-source';
import { layoutMarkers } from './marker-layout';
import { colors } from '@/theme';
import { Icon } from '@/components/icon';
import { Component, memo, useCallback, useEffect, useMemo, useRef, useState, type ReactNode } from 'react';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import { Animated, Easing, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Svg, { Path } from 'react-native-svg';
import { StationSign } from '@/components/station-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { getNativeThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from './open-free-map-config';
import { OpenFreeMapStatus } from './open-free-map-status';
import { useDeviceHeading } from './use-device-heading';
import { useReducedMotion } from '@/animations/motion-preferences';

class MapBoundary extends Component<{ children: ReactNode; fallback: ReactNode }, { failed: boolean }> {
  state = { failed: false };
  static getDerivedStateFromError() { return { failed: true }; }
  render() {
    return this.state.failed
      ? this.props.fallback
      : this.props.children;
  }
}

type MapLibre = typeof import('@maplibre/maplibre-react-native');

function loadMapLibre(): MapLibre | undefined {
  try {
    if (!TurboModuleRegistry.get('MLRNMapViewModule') || !TurboModuleRegistry.get('MLRNCameraModule')) return undefined;
    const module = require('@maplibre/maplibre-react-native') as MapLibre | undefined;
    if (module?.Map) return module;
  } catch {
    return undefined;
  }
}

const ItineraryOverlay = memo(function ItineraryOverlay({library, route}: {library: MapLibre; route?: OpenFreeMapProps['route']}) {
  if (!route) return null;
  const {GeoJSONSource,Layer} = library;
  return <GeoJSONSource id="itinerary" data={route.sources.itinerary.data as GeoJSON.FeatureCollection}>
    {route.layers.map(layer => layer.type === 'line' && layer.source === 'itinerary' ? <Layer key={layer.id} {...layer}/> : null)}
  </GeoJSONSource>;
});

const StopMarkers = memo(function StopMarkers({
  Marker,
  zoom,
  stops,
  selectedStopId,
  onSelect,
}: {
  Marker: MapLibre['Marker'];
  zoom: number;
  stops?: OpenFreeMapProps['stops'];
  selectedStopId?: string;
  onSelect?: (id: string) => void;
}) {
  return (
    <>
      {layoutMarkers(stops, zoom).map(({ stop, diameter, iconSize, line }) => (
        <Marker
          key={stop.id}
          lngLat={stop.coordinates}
          onPress={stop.busLine || stop.guidance || !onSelect ? undefined : () => onSelect(stop.id)}
        >
          <View
            accessible
            accessibilityRole={stop.busLine || stop.guidance || !onSelect ? 'image' : 'button'}
            accessibilityLabel={mapStopLabel(stop)}
            onAccessibilityTap={!stop.guidance && !stop.busLine && onSelect ? () => onSelect(stop.id) : undefined}
            accessibilityState={stop.busLine || stop.guidance ? undefined : { selected: selectedStopId === stop.id }}
            style={[
              { width: stop.stationMode ? 44 : 28, height: stop.stationMode ? 44 : 28, alignItems: 'center', justifyContent: 'center' },
              selectedStopId === stop.id && { transform: [{ scale: 1.15 }] },
              stop.guidance && { width: diameter, height: diameter, borderRadius: diameter / 2, backgroundColor: stop.guidance.color,
                borderWidth: 2, borderColor: colors.surface, boxShadow: `0px 2px 6px ${colors.shadowStrong}` },
              stop.guidance?.icon === 'dot' && { borderWidth: 2, borderColor: stop.guidance.color, backgroundColor: colors.surface },
              !!line && { width: undefined, paddingHorizontal: 5, flexDirection: 'row', gap: 4, borderRadius: 12 },
              stop.busLine && { width: 36, height: 25, borderRadius: 8, backgroundColor: colors.bus, borderWidth: 2, borderColor: colors.surface },
            ]}
          >
            {stop.guidance ? (
              <>
                {stop.guidance.icon !== 'dot' && <Icon name={stop.guidance.icon} size={iconSize} color={colors.surface} />}
                {!!line && <Text style={{ color: colors.surface, fontWeight: typeWeight.extrabold, fontSize: typeSize.eyebrow }}>{line}</Text>}
              </>
            ) : stop.busLine ? <Text style={{ color: colors.surface, fontWeight: typeWeight.extrabold, fontSize: typeSize.eyebrow }}>{stop.busLine}</Text> : <StationSign mode={stop.stationMode ?? 'bus'} size={stop.stationMode ? 32 : 24} />}
          </View>
        </Marker>
      ))}
    </>
  );
});

function LocationMarker({ Marker, coordinates, showHeading, paused, boostMotion }: {
  Marker: MapLibre['Marker'];
  coordinates: [number, number];
  showHeading: boolean;
  paused: boolean;
  boostMotion: (duration: number) => void;
}) {
  const heading = useDeviceHeading(showHeading && !paused);
  const reducedMotion = useReducedMotion();
  const MovingMarker = useMemo(() => Reanimated.createAnimatedComponent(Marker), [Marker]);
  const first = useRef(coordinates).current;
  const lng = useSharedValue(first[0]), lat = useSharedValue(first[1]);
  const suspended = useRef(false);
  const prev = useRef({ point: first, at: Date.now() });
  useEffect(() => {
    if (paused) { suspended.current = true; cancelAnimation(lng); cancelAnimation(lat); return; }
    const now = Date.now();
    const distance = distanceMeters(prev.current.point, coordinates);
    if (suspended.current) {
      suspended.current = false; prev.current = {point: coordinates, at: now};
      lng.value = coordinates[0]; lat.value = coordinates[1]; return;
    }
    if (distance < 1 && reducedMotion === false) return;
    const duration = fixDuration(distance, now - prev.current.at, reducedMotion !== false);
    const crossDateLine = Math.abs(prev.current.point[0] - coordinates[0]) > 180;
    prev.current = { point: coordinates, at: now };
    if (!crossDateLine) boostMotion(duration);
    const timing = { duration, easing: MotionEasing.linear };
    lng.value = duration && !crossDateLine ? withTiming(coordinates[0], timing) : coordinates[0];
    lat.value = duration && !crossDateLine ? withTiming(coordinates[1], timing) : coordinates[1];
  }, [coordinates, paused, reducedMotion, lng, lat, boostMotion]);
  const animatedProps = useAnimatedProps(() => ({ lngLat: [lng.value, lat.value] as MapPoint }));
  const [angle] = useState(() => new Animated.Value(0));
  const [rotation] = useState(() => angle.interpolate({
    inputRange: [-360, 360], outputRange: ['-360deg', '360deg'],
  }));
  const previousHeading = useRef<number | undefined>(undefined);

  useEffect(() => {
    if (heading === undefined) {
      previousHeading.current = undefined;
      return;
    }
    const previous = previousHeading.current;
    const wrapped = ((previous ?? heading) % 360 + 360) % 360;
    const target = (previous ?? heading) + ((heading - wrapped + 540) % 360 - 180);
    previousHeading.current = target;
    if (previous === undefined || reducedMotion !== false) {
      angle.setValue(target);
      return;
    }
    const animation = Animated.timing(angle, {
      toValue: target, duration: 205, useNativeDriver: true, isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [angle, heading, reducedMotion]);

  return (
    <MovingMarker lngLat={first} animatedProps={animatedProps}>
      <View pointerEvents="none" accessible accessibilityLabel="Your current location" style={styles.location}>
        {heading !== undefined && (
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: rotation }] }]}>
            <Svg width="100%" height="100%" viewBox="0 0 56 56">
              <Path d="M26.7 3.5 Q28 1.5 29.3 3.5 L36 13.4 Q37 15.3 35 14.8 Q28 11.6 21 14.8 Q19 15.3 20 13.4 Z"
                fill={colors.brandGreen} stroke={colors.white} strokeWidth={1.8} strokeLinejoin="round" />
            </Svg>
          </Animated.View>
        )}
        <View style={styles.locationDot} />
      </View>
    </MovingMarker>
  );
}

const styles = StyleSheet.create({
  location: { width: 56, height: 56, alignItems: 'center', justifyContent: 'center' },
  locationDot: {
    width: 22, height: 22, borderRadius: 11, borderWidth: 3,
    borderColor: colors.white, backgroundColor: colors.brandGreen,
    boxShadow: `0 2px 5px ${colors.shadowStrong}, 0 0 0 10px ${colors.locationHalo}`,
  },
});

function NativeMap({
  onRetry, library,
  fallback,
  interactive = true,
  attribution = true,
  center = openFreeMapCenter,
  zoom = openFreeMapZoom,
  route,
  stops,
  selectedStopId,
  onSelectStop,
  userLocation,
  paused = false,
  fullScreenSurface = false,
  showHeading = false,
  onPress,
  cameraMode,
  animateCamera,
  recenterKey,
  onExplore, onPickerCenter,
}: OpenFreeMapProps & { library: MapLibre; onRetry: () => void }) {
  const { Map, Camera, Marker } = library;
  const [status, setStatus] = useState('Loading map…');
  const [markerZoom, setMarkerZoom] = useState(zoom);
  const [failed, setFailed] = useState(false);
  const [mapStyle, setMapStyle] = useState<string>();
  const { suspended, fps, boostMotion, regionWillMove, regionSettled } = useMapRenderBudget(paused);
  const camera = useRef<CameraRef>(null);
  const pickerReady = useRef(false);
  const pickerPending = useRef(false);
  const coveredZoom = useRef<number | undefined>(undefined);
  const pickerPoint = useRef(center);
  const lastMarkerPress = useRef(0);
  useEffect(() => {
    if (suspended) return;
    if (coveredZoom.current !== undefined) {
      setMarkerZoom(coveredZoom.current);
      coveredZoom.current = undefined;
    }
    if (pickerPending.current && pickerReady.current) {
      pickerPending.current = false; onPickerCenter?.(pickerPoint.current);
    }
  }, [suspended, onPickerCenter]);
  const handleStopSelect = useCallback((id: string) => {
    lastMarkerPress.current = Date.now();
    onSelectStop?.(id);
  }, [onSelectStop]);
  useEffect(() => {
    let active = true;
    void getNativeThemedMapStyle().then((style) => {
      if (active) setMapStyle(style);
    });
    return () => { active = false; };
  }, []);
  const reducedMotion = useReducedMotion();
  const reader = useStationScreenReader();
  const partitionStations = useMemo(createStationPartition, []);
  const partition = useMemo(() => partitionStations(stops, selectedStopId, reader), [partitionStations, stops, selectedStopId, reader]);
  const move = useCallback((target: CameraMove, duration: number) => {
    if (duration) { boostMotion(duration); camera.current?.easeTo({ ...target, duration }); }
    else camera.current?.jumpTo(target);
  }, [boostMotion]);
  const exploreLatest = useRef(onExplore);
  exploreLatest.current = onExplore;
  const expandCluster = useCallback((point: [number,number], level:number) => {
    exploreLatest.current?.();
    move({center:point,zoom:level}, reducedMotion === false ? 250 : 0);
  }, [move, reducedMotion]);
  useMapCameraMotion(center, zoom, recenterKey, cameraMode, animateCamera, reducedMotion !== false, !status && !suspended, move);
  useEffect(() => {
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading map…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    return () => clearTimeout(timeout);
  }, []);
  if (failed) return <>{fallback}<OpenFreeMapStatus message="Map could not load." onRetry={onRetry} /></>;

  return (
    <>
      {mapStyle && <Map
        style={StyleSheet.absoluteFill}
        mapStyle={mapStyle}
        pointerEvents={suspended || (status && fallback) ? 'none' : undefined}
        accessibilityElementsHidden={suspended}
        importantForAccessibility={suspended ? 'no-hide-descendants' : 'auto'}
        androidView={fullScreenSurface ? 'surface' : 'texture'}
        preferredFramesPerSecond={fps}
        attribution={attribution}
        dragPan={interactive && !suspended}
        touchZoom={interactive && !suspended}
        touchRotate={interactive && !suspended}
        touchPitch={interactive && !suspended}
        onRegionWillChange={event => {
          if (suspended) return;
          regionWillMove(); onPickerCenter?.();
          if (event.nativeEvent.userInteraction) onExplore?.();
        }}
        onRegionDidChange={event => {
          pickerPoint.current = event.nativeEvent.center;
          if (suspended) { coveredZoom.current = event.nativeEvent.zoom; pickerPending.current = true; return; }
          regionSettled(); setMarkerZoom(event.nativeEvent.zoom);
          if (pickerReady.current) onPickerCenter?.(pickerPoint.current);
        }}
        onDidFinishLoadingMap={() => {
          setStatus(''); pickerReady.current = true;
          if (suspended) pickerPending.current = true; else onPickerCenter?.(pickerPoint.current);
        }}
        onDidFailLoadingMap={() => { pickerReady.current = false; onPickerCenter?.(); setFailed(true); }}
        onPress={() => {
          if (suspended || Date.now() - lastMarkerPress.current < 150) return;
          onPress?.();
        }}
      >
        <Camera ref={camera} initialViewState={{ center, zoom }} />
        <ItineraryOverlay library={library} route={route} />
        <NativeStationSymbols library={library} data={partition.data} onSelect={interactive && !suspended && onSelectStop ? handleStopSelect : undefined}
          onExpand={interactive && !suspended ? expandCluster : undefined} />
        <StopMarkers
          Marker={Marker}
          zoom={markerZoom}
          stops={partition.markers}
          selectedStopId={selectedStopId}
          onSelect={interactive && !suspended && onSelectStop ? handleStopSelect : undefined}
        />
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <LocationMarker Marker={Marker} coordinates={userLocation} showHeading={showHeading} paused={suspended} boostMotion={boostMotion} />
        )}
      </Map>}
      {/* An opaque sibling covers native SurfaceView as well as TextureView
          while loading, without depending on view alpha or replacing the renderer. */}
      {status && fallback && <View style={[StyleSheet.absoluteFill, { backgroundColor: colors.mapBg }]}>{fallback}</View>}
      {status && !fallback && <OpenFreeMapStatus message={status} onRetry={status.startsWith('Loading') ? undefined : onRetry} />}
    </>
  );
}

export function OpenFreeMap(props: OpenFreeMapProps) {
  const [attempt, setAttempt] = useState(0);
  const mapLibre = loadMapLibre();
  const fallback = props.fallback ?? <OpenFreeMapStatus message="Map unavailable on this device." />;
  if (!mapLibre) return fallback;
  return <MapBoundary key={attempt} fallback={fallback}><NativeMap {...props} onRetry={() => setAttempt(n => n+1)} library={mapLibre} /></MapBoundary>;
}
