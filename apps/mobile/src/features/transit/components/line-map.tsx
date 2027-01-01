import { startTransition, useCallback, useEffect, useMemo, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Animated, { FadeInDown, FadeInUp } from 'react-native-reanimated';
import { AppText } from '@/components/ui/app-text';
import type { Line, RideHighlight } from '../lib/line-model';
import { createRouteMapStyle } from '@/services/transit/route-map';
import { useReducedMotion } from '@/animations/motion-preferences';
import { MapAttribution } from '@/features/home/components/map-attribution';
import type { MapAnchor, MapStop } from '@/features/home/lib/open-free-map-config';
import { lineStationFadeStops } from '@/features/home/lib/home-map-tuning';
import { fitRoute } from '@/features/journey/lib/ride-guidance';
import { radii, spacing, themedStyles } from '@/theme/index';
import { atlasCopy as t, interfaceDirection } from '@/i18n/interface-locale';
import { GhostMapSurface } from '@/components/ui/ghost-loader';
import { DetailHomeMap } from '../hooks/transit-detail-context';

const calloutFromBelow = FadeInUp.duration(150).withInitialValues({ transform: [{ translateY: 6 }] });
const calloutFromAbove = FadeInDown.duration(150).withInitialValues({ transform: [{ translateY: -6 }] });

export type LineMapCamera = {target: 'route' | 'location'; key: number}
  | {target: 'stop'; key: number; center: [number, number]};

export function LineMap({ visibleHeight, line, highlight, selectedId, vehicles, selectedVehicleId, vehicleCallout, onSelectStop, onMapPress, userLocation, camera, onMapRotated, northResetKey }: {
  visibleHeight: number;
  line: Line;
  highlight?: RideHighlight;
  selectedId?: string;
  vehicles: readonly MapStop[];
  selectedVehicleId?: string;
  vehicleCallout?: ReactNode;
  onSelectStop?: (id: string) => void;
  onMapPress?: () => void;
  userLocation?: [number, number];
  onMapRotated?: (rotated: boolean) => void;
  northResetKey?: number;
  camera?: LineMapCamera;
}) {
  const styles = useStyles();
  const { top, left } = useSafeAreaInsets();
  const [size, setSize] = useState({ width: 0, height: 0 });
  const [mapReady, setMapReady] = useState(false);
  const onMapReady = useCallback(() => setMapReady(true), []);
  const [projected, setProjected] = useState<{ id: string; point: [number, number] }>();
  const reduced = useReducedMotion();
  const vehicle = vehicles.find(marker => marker.id === selectedVehicleId);
  useEffect(() => {
    if (!vehicle) setProjected(undefined);
  }, [vehicle]);
  const anchor = useMemo<MapAnchor | undefined>(() => vehicle && ({
    coordinates: vehicle.coordinates,
    onProject: point => setProjected(previous => previous?.id === vehicle.id &&
      previous.point[0] === point[0] && previous.point[1] === point[1] ? previous : { id: vehicle.id, point }),
  }), [vehicle]);
  const viewportHeight = Math.min(size.height, visibleHeight);
  const contentInset = useMemo(() => ({
    top: 0, left: 0, right: 0, bottom: size.height - viewportHeight,
  }), [size.height, viewportHeight]);
  const geometry = useMemo(() => {
    // Never guess coordinates from a display name or draw an unrelated line.
    if (!line.stops.length) return null;
    const stops = line.stops;
    const segment = highlight ? stops.slice(highlight.board, highlight.exit + 1) : stops;
    const stopPoints = segment.flatMap(s => s.coordinates ? [s.coordinates] : []);
    const points = highlight ? stopPoints.concat(line.rideShape ?? []) : line.shape?.length ? line.shape : stopPoints;
    if (!points.length) return null;
    const kind = line.mode;
    const start = highlight?.board ?? 0;
    const end = highlight?.exit ?? stops.length - 1;
    const route = createRouteMapStyle(line.shape ? [
      {kind, coordinates: line.shape, muted: !!line.rideShape},
      ...(line.rideShape ? [{kind, coordinates: line.rideShape}] : []),
    ] : []);
    const markers: MapStop[] = stops.flatMap(({ id, name, coordinates }, i) => {
      if (!coordinates) return [];
      const accessibilityLabel = highlight && (i === start ? t('Board: ', 'עלייה: ') + name
        : i === end ? t('Get off: ', 'ירידה: ') + name : undefined);
      return [{id, coordinates, name, stationMode: kind, accessibilityLabel: accessibilityLabel || undefined}];
    });
    return { route, markers, points, kind };
  }, [line, highlight]);
  const map = useMemo(() => {
    if (!geometry) return null;
    const {points, kind} = geometry;
    const fit = fitRoute(points, size.width, viewportHeight);
    const {signStart, signFull} = lineStationFadeStops({fitZoom: fit.zoom, mode: kind});
    // Round down inside the fade band so both endpoints remain on screen.
    const zoom = fit.zoom > signStart && fit.zoom < signFull ? signStart : fit.zoom;
    return { route: geometry.route, markers: [...geometry.markers, ...vehicles], center: fit.center, zoom, stationFade: {fitZoom: zoom, mode: kind} };
  }, [geometry, size.width, viewportHeight, vehicles]);

  if (!map) return <View style={styles.unavailable}><AppText>{t('Map unavailable for this trip','המפה אינה זמינה לנסיעה זו')}</AppText></View>;
  const centeredOnStop = camera?.target === 'stop' ? camera.center : undefined;
  const centeredOnLocation = camera?.target === 'location' && userLocation;
  const point = projected?.id === vehicle?.id ? projected?.point : undefined;
  return (
    <View testID="line-map" pointerEvents="box-none" style={StyleSheet.absoluteFill}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        startTransition(() => setSize(previous => previous.width === width && previous.height === height ? previous : {width, height}));
      }}>
      {size.width > 0 && <DetailHomeMap contentInset={contentInset} individualStationSigns stationFade={map.stationFade} interactive={!!onSelectStop} route={map.route} stops={map.markers}
        selectedStopId={selectedVehicleId ?? selectedId} anchor={anchor} onSelectStop={onSelectStop} onPress={onMapPress} userLocation={userLocation}
        center={centeredOnStop ?? (centeredOnLocation || map.center)} zoom={centeredOnLocation ? 15 : map.zoom}
        cameraMode={centeredOnStop ? 'pan' : undefined}
        onMapReady={onMapReady} onMapRotated={onMapRotated} northResetKey={northResetKey} recenterKey={camera?.key} animateCamera={reduced === false} />}
      {!mapReady && <GhostMapSurface accessibilityLabel={t('Loading map…','המפה בטעינה…')} />}
      {mapReady && <MapAttribution style={[styles.attribution, { top: top + spacing.xs + 52, start: 16 + left }]} />}
      {point && vehicleCallout && vehicle && (
        <VehicleCallout key={vehicle.id} point={point} size={{width: size.width, height: viewportHeight}} animate={reduced === false}>
          {vehicleCallout}
        </VehicleCallout>
      )}
    </View>
  );
}

function VehicleCallout({ point: [x, y], size, animate, children }: {
  point: [number, number];
  size: { width: number; height: number };
  animate: boolean;
  children: ReactNode;
}) {
  const styles = useStyles();
  const edge = 8;
  const markerGap = 17;
  if (!Number.isFinite(x) || !Number.isFinite(y) || x < 0 || x > size.width || y < 0 || y > size.height || size.width <= edge * 2) return null;
  const width = Math.min(250, size.width - edge * 2);
  const start = Math.max(edge, Math.min(x - width / 2, size.width - width - edge));
  const above = y > size.height / 2;
  const maxHeight = (above ? y : size.height - y) - markerGap - edge;
  if (maxHeight <= 0) return null;
  const vertical = above ? { bottom: size.height - y + markerGap } : { top: y + markerGap };
  return (
    <View pointerEvents="box-none" style={[styles.calloutLayer, {height: size.height}]}>
      <Animated.View testID="vehicle-map-callout" entering={animate ? (above ? calloutFromBelow : calloutFromAbove) : undefined}
        style={[styles.callout, { start, width }, vertical]}>
        <ScrollView nestedScrollEnabled style={[styles.calloutSurface, { maxHeight, direction: interfaceDirection() }]}>
          {children}
        </ScrollView>
        <View pointerEvents="none" style={[styles.pointer,
          { start: Math.max(2, Math.min(x - start - 7, width - 16)) },
          above ? styles.pointerDown : styles.pointerUp]} />
      </Animated.View>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  unavailable: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  attribution: { position: 'absolute' },
  calloutLayer: { ...StyleSheet.absoluteFill, bottom: undefined, direction: 'ltr' },
  callout: { position: 'absolute' },
  calloutSurface: { backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1,
    borderColor: colors.glassBorder, boxShadow: `0px 4px 12px ${colors.shadowLight}` },
  pointer: { position: 'absolute', borderLeftWidth: 7, borderRightWidth: 7,
    borderLeftColor: 'transparent', borderRightColor: 'transparent' },
  pointerDown: { bottom: -7, borderTopWidth: 8, borderTopColor: colors.surface },
  pointerUp: { top: -7, borderBottomWidth: 8, borderBottomColor: colors.surface },
}));
