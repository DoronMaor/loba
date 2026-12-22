import { transportColors } from '@/api/transport-mode';
import { useMemo, useState } from 'react';
import { StyleSheet, View } from 'react-native';
import { AppText } from '@/components/app-text';
import type { RideHighlight } from './line-stops';
import { createRouteMapStyle } from '@/api/route-map';
import type { DirectionDetail } from '@/api/transit-reader';
import { useReducedMotion } from '@/animations/motion-preferences';
import { StaticMapPreview } from '@/features/home/static-map-preview';
import { HomeMap } from '@/features/home/home-map';
import type { MapStop } from '@/features/home/open-free-map-config';
import { fitRoute } from '@/features/journey/ride-guidance';
import { colors } from '@/theme';

export type Line = DirectionDetail;

export function LineMap({ line, highlight, selectedId, expanded = false }: {
  line: Line;
  expanded?: boolean;
  highlight?: RideHighlight;
  selectedId?: string;
}) {
  const [size, setSize] = useState({ width: 0, height: 0 });
  const reduced = useReducedMotion();
  const map = useMemo(() => {
    // Never guess coordinates from a display name or draw an unrelated line.
    if (!line.stops.length) return null;
    const stops = line.stops;
    const points = line.shape?.length ? line.shape : stops.flatMap(s => s.coordinates ? [s.coordinates] : []);
    if (!points.length) return null;
    const kind = line.mode;
    const color = transportColors[kind];
    const start = highlight?.board ?? 0;
    const end = highlight?.exit ?? stops.length - 1;
    const route = createRouteMapStyle(line.shape ? [
      {kind, coordinates: line.shape, muted: !!line.rideShape},
      ...(line.rideShape ? [{kind, coordinates: line.rideShape}] : []),
    ] : []);
    const markers: MapStop[] = stops.flatMap(({ id, name, coordinates }, i) => {
      if (!coordinates) return [];
      const focus = id === selectedId;
      const icon = focus ? 'pin' : i === end ? 'flag' : i === start ? kind : 'dot';
      return { id, coordinates, name, guidance: { icon, label: highlight && i === start ? 'Board: ' + name : highlight && i === end ? 'Get off: ' + name : name,
        color: focus || i === end ? colors.dark : i < start || i > end ? colors.inkMuted : color } };
    });
    // Draw the chosen stop above nearby markers on short maps.
    markers.sort((a, b) => Number(a.id === selectedId) - Number(b.id === selectedId));
    return { route, markers, ...fitRoute(points, size.width, size.height) };
  }, [line, highlight, selectedId, size]);

  if (!map) return <View style={StyleSheet.absoluteFill}><AppText>Map unavailable for this trip</AppText></View>;
  return (
    <View testID="line-map" pointerEvents={expanded ? "none" : "box-none"} style={StyleSheet.absoluteFill} accessible={expanded}
      accessibilityLabel={'Map of line ' + line.id}
      onLayout={({ nativeEvent: { layout: { width, height } } }) => setSize({ width, height })}>
      {size.width > 0 && (expanded ? <HomeMap interactive={false} route={map.route} stops={map.markers}
        center={map.center} zoom={map.zoom} animateCamera={reduced === false} /> : <StaticMapPreview center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} />)}
    </View>
  );
}
