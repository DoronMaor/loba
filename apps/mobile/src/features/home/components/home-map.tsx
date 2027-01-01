import type { LineStationFade } from '../lib/home-map-tuning';
import { memo } from 'react';
import { StyleSheet, View } from 'react-native';
import { OpenFreeMap } from './open-free-map';
import type { createRouteMapStyle } from '@/services/transit/route-map';
import type { MapStop, OpenFreeMapProps } from '../lib/open-free-map-config';

export const HomeMap = memo(function HomeMap({
  paused = false,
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
  onViewportChange,
  onMapReady,
  onMapRotated,
  northResetKey,
}: {
  paused?: boolean;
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
  onViewportChange?: OpenFreeMapProps['onViewportChange'];
  onMapReady?: OpenFreeMapProps['onMapReady'];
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
        onViewportChange={onViewportChange}
        onMapReady={onMapReady}
        onMapRotated={onMapRotated}
        northResetKey={northResetKey}
      />
    </View>
  );
});
