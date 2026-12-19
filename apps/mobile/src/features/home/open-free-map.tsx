import { Icon } from '@/components/icon';
import { Component, memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import { Animated, Easing, StyleSheet, Text, TurboModuleRegistry, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BusStopSign } from '@/components/bus-stop-sign';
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
  stops,
  selectedStopId,
  onSelect,
}: {
  Marker: MapLibre['Marker'];
  stops?: OpenFreeMapProps['stops'];
  selectedStopId?: string;
  onSelect: (id: string) => void;
}) {
  return (
    <>
      {stops?.filter((stop) => Array.isArray(stop.coordinates) && stop.coordinates.length === 2).map((stop) => (
        <Marker
          key={stop.id}
          lngLat={stop.coordinates}
          onPress={stop.busLine || stop.guidance ? undefined : () => onSelect(stop.id)}
        >
          <View
            accessible
            accessibilityRole={stop.busLine || stop.guidance ? 'image' : 'button'}
            accessibilityLabel={stop.busLine || stop.guidance ? stop.name : `Sample stop near ${stop.name}`}
            accessibilityState={stop.busLine || stop.guidance ? undefined : { selected: selectedStopId === stop.id }}
            style={[
              { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
              selectedStopId === stop.id && { transform: [{ scale: 1.15 }] },
              stop.guidance && { width: 38, height: 38, borderRadius: 19, backgroundColor: stop.guidance.color,
                borderWidth: 3, borderColor: '#fff', boxShadow: '0px 2px 6px #10201955' },
              stop.guidance?.icon === 'dot' && { width: 12, height: 12, borderWidth: 2, borderColor: stop.guidance.color, backgroundColor: '#fff' },
              stop.guidance && stop.id === 'vehicle' && { width: undefined, paddingHorizontal: 8, flexDirection: 'row', gap: 4, borderRadius: 12 },
              stop.busLine && { width: 36, height: 25, borderRadius: 8, backgroundColor: '#25583e', borderWidth: 2, borderColor: '#fff' },
            ]}
          >
            {stop.guidance ? (
              <>
                {stop.guidance.icon !== 'dot' && <Icon name={stop.guidance.icon} size={21} color="#fff" />}
                {stop.id === 'vehicle' && <Text style={{ color: '#fff', fontWeight: '800', fontSize: 13 }}>{stop.guidance.label.split(' ').at(-1)}</Text>}
              </>
            ) : stop.busLine ? <Text style={{ color: '#fff', fontWeight: '800', fontSize: 11 }}>{stop.busLine}</Text> : <BusStopSign />}
          </View>
        </Marker>
      ))}
    </>
  );
});

function LocationMarker({ Marker, coordinates, showHeading }: {
  Marker: MapLibre['Marker'];
  coordinates: [number, number];
  showHeading: boolean;
}) {
  const heading = useDeviceHeading(showHeading);
  const reducedMotion = useReducedMotion();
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
    <Marker lngLat={coordinates}>
      <View pointerEvents="none" accessible accessibilityLabel="Your current location" style={styles.location}>
        {heading !== undefined && (
          <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: rotation }] }]}>
            <Svg width="100%" height="100%" viewBox="0 0 78 78">
              <Path d="M39 39 L11.42 11.42 A39 39 0 0 1 66.58 11.42 Z" fill="#118342" fillOpacity={0.5} />
            </Svg>
          </Animated.View>
        )}
        <View style={styles.locationDot} />
      </View>
    </Marker>
  );
}

const styles = StyleSheet.create({
  location: { width: 78, height: 78, borderRadius: 39, backgroundColor: '#6bc97b55', alignItems: 'center', justifyContent: 'center' },
  locationDot: { width: 23, height: 23, borderRadius: 12, borderWidth: 3, borderColor: '#fff', backgroundColor: '#141615' },
});

function NativeMap({
  library,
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
  showHeading = false,
  onPress,
  animateCamera,
  recenterKey,
}: OpenFreeMapProps & { library: MapLibre }) {
  const { Map, Camera, GeoJSONSource, Layer, Marker } = library;
  const [status, setStatus] = useState('Loading OpenFreeMap…');
  const [failed, setFailed] = useState(false);
  const [mapStyle, setMapStyle] = useState<string>();
  const camera = useRef<CameraRef>(null);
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
  useEffect(() => {
    const target = { center, zoom, bearing: 0, pitch: 0 };
    if (animateCamera) camera.current?.easeTo({ ...target, duration: 320 });
    else camera.current?.jumpTo(target);
  }, [center, zoom, recenterKey, animateCamera]);
  useEffect(() => {
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading OpenFreeMap…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    return () => clearTimeout(timeout);
  }, []);
  if (failed) return fallback ?? <OpenFreeMapStatus message="OpenFreeMap could not load." />;
  const routeLayers = route?.layers.filter((layer) => layer.type === 'line' && layer.source === 'itinerary');
  return (
    <>
      {status && fallback}
      {mapStyle && <Map
        style={[StyleSheet.absoluteFill, status && fallback ? { opacity: 0 } : undefined]}
        mapStyle={mapStyle}
        androidView="texture"
        attribution={attribution}
        dragPan={interactive}
        touchZoom={interactive}
        touchRotate={interactive}
        touchPitch={interactive}
        onDidFinishLoadingMap={() => setStatus('')}
        onDidFailLoadingMap={() => setFailed(true)}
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
          stops={stops}
          selectedStopId={selectedStopId}
          onSelect={handleStopSelect}
        />
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <LocationMarker Marker={Marker} coordinates={userLocation} showHeading={showHeading} />
        )}
      </Map>}
      {status && !fallback && <OpenFreeMapStatus message={status} />}
    </>
  );
}

export function OpenFreeMap(props: OpenFreeMapProps) {
  const mapLibre = loadMapLibre();
  const fallback = props.fallback ?? <OpenFreeMapStatus message="MapLibre is unavailable in this installation. You can try OpenFreeMap in your browser." />;
  if (!mapLibre) return fallback;
  return <MapBoundary fallback={fallback}><NativeMap {...props} library={mapLibre} /></MapBoundary>;
}
