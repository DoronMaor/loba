import { typeSize, typeWeight } from '@/theme/typography';
import { ExpandMapButton } from './map-actions';
import { colors } from '@/theme';
import { BackButton } from '@/components/back-button';
import { useState, type ReactNode } from 'react';
import { useLocalSearchParams } from 'expo-router';
import { useWindowDimensions, ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineMap } from './line-map';
import { LineStops } from './line-stops';

import type { TransitDeparture } from '@/api/transit';
import { transitReader } from '@/api/transit-reader';
import { useQuery } from '@tanstack/react-query';

function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={s.screen} contentContainerStyle={[s.page, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>;
}

export function Timetable({ rows }: { rows: readonly TransitDeparture[] }) {
  const { width, fontScale } = useWindowDimensions();
  const stacked = width / Math.max(1,fontScale) < 325;
  return <View style={s.section}>
    {!stacked && <View style={s.between}><Text style={s.caption}>SCHEDULED</Text><Text style={s.caption}>EXPECTED</Text><Text style={s.caption}>STATUS</Text></View>}
    {rows.map((row, index) => <View key={row.line+':'+row.time+':'+index} accessible accessibilityLabel={row.line+', scheduled '+row.time+', expected '+row.expected+', '+row.status} style={[s.between, s.schedule, index % 2 === 0 && s.soft, stacked && {flexDirection:'column',alignItems:'flex-start'}]}>
      <Text style={s.secondary}>{stacked ? 'Scheduled ' : ''}{row.time}</Text><Text style={s.title}>{stacked ? 'Expected ' : ''}{row.expected}</Text><Text style={row.status === 'On time' ? s.green : row.status.startsWith('+') ? s.amber : s.secondary}>{row.status}</Text>
    </View>)}
  </View>;
}

function Progress({ stop, total }: { stop: number; total: number }) {
  return <View accessibilityElementsHidden importantForAccessibility="no-hide-descendants" style={s.progress}>{Array.from({ length: Math.min(total, 15) }, (_, index) => <View style={[s.tick, index < Math.ceil(stop / total * Math.min(total, 15)) && s.tickActive]} key={index} />)}</View>;
}

export function JourneyScreen() {
  const { id, vehicle: vehicleId } = useLocalSearchParams<{ id: string; vehicle?: string }>();
  const query = useQuery({ queryKey: ['transit','vehicle',id,vehicleId], queryFn: () => transitReader.getVehicleTrip(id, vehicleId!) , enabled: !!vehicleId });
  const line = query.data?.line;
  const [selected, setSelected] = useState<string>();
  const vehicle = query.data?.vehicle;
  const [expanded, setExpanded] = useState(false);
  if (vehicleId && (query.isPending || query.isError)) return <Screen><BackButton floating={false} /><Text>{query.isError ? 'Could not load vehicle' : 'Loading vehicle…'}</Text></Screen>;
  if (!query.data || !line || !vehicle) return <Screen><BackButton floating={false} /><Text style={s.heading}>Vehicle not found</Text></Screen>;
  const nextIndex = query.data.nextStopIndex;
  return <Screen>
    <View style={[s.hero, s.dark]}><BackButton floating={false} dark /><Text accessibilityRole="header" style={s.white}>{line.id} · {line.to}</Text></View>
    <View style={[s.map, expanded && s.expanded]}>
      <LineMap expanded={expanded} line={line} selectedId={selected ?? line.stops[nextIndex]?.id} />
      <ExpandMapButton expanded={expanded} onPress={() => setExpanded(!expanded)} style={s.mapButton} />
    </View>
    <Text accessibilityRole="header" style={s.heading}>Next stop · {vehicle.next}</Text>
    <Text style={s.secondary}>Trip simulation · Observation age at sampling: {vehicle.observationAgeSeconds} s</Text>
    <Text style={s.secondary}>Vehicle {vehicle.id} · {vehicle.speed} km/h · {nextIndex + 1} of {query.data.stopCount} stops</Text>
    <Progress stop={nextIndex + 1} total={query.data.stopCount} />
    <LineStops line={line} stops={line.stops.slice(Math.max(0, nextIndex - 1))}
      selectedId={selected} onSelect={setSelected} next={vehicle.nextStopId} />
  </Screen>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgNeutral },
  page: { paddingHorizontal: 14, width: '100%', maxWidth: 520, alignSelf: 'center', gap: 10 },
  section: { gap: 10 },
  dark: { backgroundColor: colors.ink },
  hero: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 12, gap: 10, borderRadius: 18 },
  heading: { fontSize: typeSize.title, color: colors.ink, fontWeight: typeWeight.extrabold },
  title: { color: colors.ink, fontSize: typeSize.body, fontWeight: typeWeight.bold },
  caption: { color: colors.inkSubtle, fontSize: typeSize.tiny },
  secondary: { color: colors.inkSubtle, fontSize: typeSize.hint },
  white: { flexShrink: 1, color: colors.surface, fontWeight: typeWeight.bold },
  green: { color: colors.accent, fontSize: typeSize.hint, fontWeight: typeWeight.semibold },
  amber: { color: colors.warning, fontSize: typeSize.hint },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  map: { height: 174, borderRadius: 16, overflow: 'hidden' },
  expanded: { height: 285 },
  mapButton: { position: 'absolute', bottom: 8, end: 8 },
  schedule: { padding: 11, borderRadius: 7 },
  soft: { backgroundColor: colors.surfaceMuted },
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  tick: { width: 6, height: 6, borderRadius: 3, backgroundColor: colors.controlBorder },
  tickActive: { backgroundColor: colors.inkMuted },
});
