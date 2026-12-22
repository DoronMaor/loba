import Reanimated, { cancelAnimation, Easing as MotionEasing, useAnimatedProps, useSharedValue, withTiming } from 'react-native-reanimated';
import { distanceMeters, fixDuration, type MapPoint } from './location-motion';
import { useMapCameraMotion, type CameraMove } from './use-map-camera-motion';
import { typeSize, typeWeight } from '@/theme/typography';
import { mapStopLabel } from './open-free-map-config';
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
import { getThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from './open-free-map-config';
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
      {layoutMarkers(stops?.filter(stop => stop.coordinates?.length === 2), zoom).map(({ stop, diameter, iconSize, line }) => (
        <Marker
          key={stop.id}
          lngLat={stop.coordinates}
          onPress={stop.busLine || stop.guidance || !onSelect ? undefined : () => onSelect(stop.id)}
        >
          <View
            accessible
            accessibilityRole={stop.busLine || stop.guidance || !onSelect ? 'image' : 'button'}
            accessibilityLabel={mapStopLabel(stop)}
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

function LocationMarker({ Marker, coordinates, showHeading, paused }: {
  Marker: MapLibre['Marker'];
  coordinates: [number, number];
  showHeading: boolean;
  paused: boolean;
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
    const timing = { duration, easing: MotionEasing.linear };
    lng.value = duration && !crossDateLine ? withTiming(coordinates[0], timing) : coordinates[0];
    lat.value = duration && !crossDateLine ? withTiming(coordinates[1], timing) : coordinates[1];
  }, [coordinates, paused, reducedMotion, lng, lat]);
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
  showHeading = false,
  onPress,
  cameraMode,
  animateCamera,
  recenterKey,
  onExplore, onPickerCenter,
}: OpenFreeMapProps & { library: MapLibre; onRetry: () => void }) {
  const { Map, Camera, GeoJSONSource, Layer, Marker } = library;
  const [status, setStatus] = useState('Loading map…');
  const [markerZoom, setMarkerZoom] = useState(zoom);
  const [failed, setFailed] = useState(false);
  const [mapStyle, setMapStyle] = useState<string>();
  const camera = useRef<CameraRef>(null);
  const pickerReady = useRef(false);
  const pickerPoint = useRef(center);
  const lastMarkerPress = useRef(0);
  const handleStopSelect = useCallback((id: string) => {
    lastMarkerPress.current = Date.now();
    onSelectStop?.(id);
  }, [onSelectStop]);
  useEffect(() => {
    let active = true;
    void getThemedMapStyle().then((style) => {
      if (active) setMapStyle(typeof style === 'string' ? style : JSON.stringify(style));
    });
    return () => { active = false; };
  }, []);
  const reducedMotion = useReducedMotion();
  const move = useCallback((target: CameraMove, duration: number) => {
    if (duration) camera.current?.easeTo({ ...target, duration });
    else camera.current?.jumpTo(target);
  }, []);
  useMapCameraMotion(center, zoom, recenterKey, cameraMode, animateCamera, reducedMotion !== false, !status && !paused, move);
  useEffect(() => {
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading map…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    return () => clearTimeout(timeout);
  }, []);
  if (failed) return <>{fallback}<OpenFreeMapStatus message="Map could not load." onRetry={onRetry} /></>;
  const routeLayers = route?.layers.filter((layer) => layer.type === 'line' && layer.source === 'itinerary');
  return (
    <>
      {status && fallback}
      {mapStyle && <Map
        style={[StyleSheet.absoluteFill, status && fallback ? { opacity: 0 } : undefined]}
        mapStyle={mapStyle}
        pointerEvents={status && fallback ? 'none' : undefined}
        androidView="texture"
        attribution={attribution}
        dragPan={interactive}
        touchZoom={interactive}
        touchRotate={interactive}
        touchPitch={interactive}
        onRegionWillChange={event => { onPickerCenter?.(); if (event.nativeEvent.userInteraction) onExplore?.(); }}
        onRegionDidChange={event => { setMarkerZoom(event.nativeEvent.zoom); pickerPoint.current = event.nativeEvent.center; if (pickerReady.current) onPickerCenter?.(pickerPoint.current); }}
        onDidFinishLoadingMap={() => { setStatus(''); pickerReady.current = true; onPickerCenter?.(pickerPoint.current); }}
        onDidFailLoadingMap={() => { pickerReady.current = false; onPickerCenter?.(); setFailed(true); }}
        onPress={() => {
          if (Date.now() - lastMarkerPress.current < 150) return;
          onPress?.();
        }}
      >
        <Camera ref={camera} initialViewState={{ center, zoom }} />
        {route && routeLayers && (
          <GeoJSONSource id="itinerary" data={route.sources.itinerary.data as GeoJSON.FeatureCollection}>
            {routeLayers.map((layer) => layer.type === 'line' && <Layer key={layer.id} {...layer} />)}
          </GeoJSONSource>
        )}
        <StopMarkers
          Marker={Marker}
          zoom={markerZoom}
          stops={stops}
          selectedStopId={selectedStopId}
          onSelect={onSelectStop ? handleStopSelect : undefined}
        />
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <LocationMarker Marker={Marker} coordinates={userLocation} showHeading={showHeading} paused={paused} />
        )}
      </Map>}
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
