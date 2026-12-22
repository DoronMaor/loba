import { typeSize, typeWeight } from '@/theme/typography';
import { ExpandMapButton } from './map-actions';
import { colors } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { useMemo, useState, type ReactNode } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { LineMap } from './line-map';
import { LineStops } from './line-stops';

import { transitApi, type TransitDeparture } from '@/api/transit';

function Screen({ children }: { children: ReactNode }) {
  const insets = useSafeAreaInsets();
  return <ScrollView style={s.screen} contentContainerStyle={[s.page, { paddingTop: insets.top + 10, paddingBottom: insets.bottom + 24 }]}>{children}</ScrollView>;
}

function Back({ label = 'Back', light = false }: { label?: string; light?: boolean }) {
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel={label} onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={s.hit}>
    <Text style={light ? s.white : s.title}>‹  {label}</Text>
  </FeedbackPressable>;
}

export function Timetable({ rows }: { rows: readonly TransitDeparture[] }) {
  return <View style={s.section}>
    <View style={s.between}><Text style={s.caption}>SCHEDULED</Text><Text style={s.caption}>EXPECTED</Text><Text style={s.caption}>STATUS</Text></View>
    {rows.map((row, index) => <View key={row.time} style={[s.between, s.schedule, index % 2 === 0 && s.soft]}>
      <Text style={s.secondary}>{row.time}</Text><Text style={s.title}>{row.expected}</Text><Text style={row.status === 'On time' ? s.green : row.status.startsWith('+') ? s.amber : s.secondary}>{row.status}</Text>
    </View>)}
  </View>;
}

function Progress({ stop }: { stop: number }) {
  return <View style={s.progress}>{Array.from({ length: 15 }, (_, index) => <View style={[s.tick, index <= Math.round(stop / 2) && s.tickActive]} key={index} />)}</View>;
}

export function JourneyScreen() {
  const { id, vehicle: vehicleId } = useLocalSearchParams<{ id: string; vehicle?: string }>();
  const line = useMemo(() => transitApi.getLine(id), [id]);
  const [selected, setSelected] = useState<string>();
  const vehicle = line?.vehicles.find((entry) => entry.id === vehicleId) ?? line?.vehicles[0];
  const [expanded, setExpanded] = useState(false);
  if (!line || !vehicle) return <Screen><Back /><Text style={s.heading}>Vehicle not found</Text></Screen>;
  const nextIndex = line.stops.findIndex((stop) => stop.name === vehicle.next);
  return <Screen>
    <View style={[s.hero, s.dark]}><Back label={line.id + ' · ' + line.to} light /></View>
    <View style={[s.map, expanded && s.expanded]}>
      <LineMap line={line} selectedId={selected ?? line.stops[nextIndex]?.id} />
      <ExpandMapButton expanded={expanded} onPress={() => setExpanded(!expanded)} style={s.mapButton} />
    </View>
    <Text style={s.heading}>Trip simulation</Text>
    <Text style={s.secondary}>Vehicle {vehicle.id} · {vehicle.speed} km/h · {vehicle.stop} of 28 stops</Text>
    <Progress stop={vehicle.stop} />
    <LineStops line={line} stops={line.stops.slice(Math.max(0, nextIndex - 1))}
      selectedId={selected} onSelect={setSelected} next={vehicle.next} />
  </Screen>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.bgNeutral },
  page: { paddingHorizontal: 14, width: '100%', maxWidth: 520, alignSelf: 'center', gap: 10 },
  section: { gap: 10 },
  dark: { backgroundColor: colors.ink },
  hero: { paddingHorizontal: 14, paddingVertical: 12, gap: 10, borderRadius: 18 },
  hit: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  heading: { fontSize: typeSize.title, color: colors.ink, fontWeight: typeWeight.extrabold },
  title: { color: colors.ink, fontSize: typeSize.body, fontWeight: typeWeight.bold },
  caption: { color: colors.inkSubtle, fontSize: typeSize.tiny },
  secondary: { color: colors.inkSubtle, fontSize: typeSize.hint },
  white: { color: colors.surface, fontWeight: typeWeight.bold },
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
  tickActive: { backgroundColor: colors.accent },
});
