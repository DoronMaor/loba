import { Component, memo, useCallback, useEffect, useRef, useState, type ReactNode } from 'react';
import type { CameraRef } from '@maplibre/maplibre-react-native';
import { Animated, Easing, StyleSheet, TurboModuleRegistry, View } from 'react-native';
import Svg, { Path } from 'react-native-svg';
import { BusStopSign } from '@/components/bus-stop-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { getThemedMapStyle, openFreeMapCenter, openFreeMapZoom, type OpenFreeMapProps } from './open-free-map-config';
import { OpenFreeMapStatus } from './open-free-map-status';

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
          onPress={() => onSelect(stop.id)}
        >
          <View
            accessible
            accessibilityRole="button"
            accessibilityLabel={`Sample stop near ${stop.name}`}
            accessibilityState={{ selected: selectedStopId === stop.id }}
            style={[
              { width: 28, height: 28, alignItems: 'center', justifyContent: 'center' },
              selectedStopId === stop.id && { transform: [{ scale: 1.15 }] },
            ]}
          >
            <BusStopSign />
          </View>
        </Marker>
      ))}
    </>
  );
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
  heading,
  onPress,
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
  const smoothedHeading = useRef(new Animated.Value(heading ?? 0)).current;
  const currentHeading = useRef(heading ?? 0);
  useEffect(() => {
    if (heading === undefined) return;
    const delta = ((heading - currentHeading.current + 540) % 360) - 180;
    currentHeading.current += delta;
    Animated.timing(smoothedHeading, {
      toValue: currentHeading.current,
      duration: 205,
      useNativeDriver: true,
    }).start();
  }, [heading, smoothedHeading]);
  const compassRotate = smoothedHeading.interpolate({
    inputRange: [-360, 360],
    outputRange: ['-360deg', '360deg'],
  });
  useEffect(() => {
    let active = true;
    void getThemedMapStyle().then((style) => {
      if (active) setMapStyle(typeof style === 'string' ? style : JSON.stringify(style));
    });
    return () => { active = false; };
  }, []);
  useEffect(() => {
    camera.current?.jumpTo({ center, zoom, bearing: 0, pitch: 0 });
  }, [center, zoom, recenterKey]);
  useEffect(() => {
    const timeout = setTimeout(() => setStatus((previous) => previous === 'Loading OpenFreeMap…'
      ? 'The map is taking longer than expected.'
      : previous), 10000);
    return () => clearTimeout(timeout);
  }, []);
  if (failed) return fallback ?? <OpenFreeMapStatus message="OpenFreeMap could not load." />;
  const routeLayer = route?.layers.find((layer) => layer.id === 'route' && layer.type === 'line');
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
        {route && routeLayer?.type === 'line' && (
          <GeoJSONSource id="itinerary" data={route.sources.itinerary.data as GeoJSON.FeatureCollection}>
            <Layer {...routeLayer} />
          </GeoJSONSource>
        )}
        <StopMarkers
          Marker={Marker}
          stops={stops}
          selectedStopId={selectedStopId}
          onSelect={handleStopSelect}
        />
        {Array.isArray(userLocation) && userLocation.length === 2 && (
          <Marker lngLat={userLocation}>
            <View pointerEvents="none" accessible accessibilityLabel="Your current location" style={{ width: 78, height: 78, borderRadius: 39, backgroundColor: '#6bc97b55', alignItems: 'center', justifyContent: 'center' }}>
              {heading !== undefined && (
                <Animated.View style={[StyleSheet.absoluteFill, { transform: [{ rotate: compassRotate }] }]}>
                  <Svg width="100%" height="100%" viewBox="0 0 78 78">
                    <Path d="M39 39 L11.42 11.42 A39 39 0 0 1 66.58 11.42 Z" fill="#118342" fillOpacity={0.5} />
                  </Svg>
                </Animated.View>
              )}
              <View style={{ width: 23, height: 23, borderRadius: 12, borderWidth: 3, borderColor: '#fff', backgroundColor: '#141615' }} />
            </View>
          </Marker>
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
