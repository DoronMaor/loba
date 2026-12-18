import { FeedbackPressable } from '@/components/feedback-pressable';
import { useState, type ReactNode } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';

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

function RouteMap({ expanded, onToggle, station = false }: { expanded?: boolean; onToggle: () => void; station?: boolean }) {
  return <View style={[s.map, expanded && s.expanded]}>
    <Svg width="100%" height="100%" viewBox="0 0 340 150" preserveAspectRatio="none">
      <Rect width={340} height={150} fill="#e6eae1" />
      <Rect x={19} y={15} width={55} height={53} rx={6} fill="#d5e1d0" />
      <Rect x={239} y={84} width={70} height={52} rx={6} fill="#d5e1d0" />
      <Path d="M-10 138 345 12 M-10 89 350 121 M39 -5 72 155 M166 -8 196 155 M298 -6 270 150 M-10 20 350 65" stroke="#fff" strokeWidth={7} fill="none" />
      <Path d={station ? 'M0 45 340 102' : 'M25 123 74 89 141 89 169 55 235 55 299 16'} stroke="#3266b6" strokeWidth={3} fill="none" />
      {(station ? [[70, 57], [168, 73], [235, 84], [291, 94]] : [[25, 123], [74, 89], [141, 89], [169, 55], [235, 55], [299, 16]]).map(([cx, cy]) =>
        <Circle key={cx} cx={cx} cy={cy} r={station && cx === 168 ? 9 : 4} stroke="#3266b6" strokeWidth={2} fill={station && cx === 168 ? '#202020' : '#fff'} />
      )}
    </Svg>
    <View style={s.mapLive}><Text style={s.green}>●  Sample map</Text></View>
    <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse map' : 'Expand map'} onPress={onToggle} style={s.mapButton}><Text>{expanded ? '−' : '⛶'}</Text></FeedbackPressable>
  </View>;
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
  const line = transitApi.getLine(id);
  const vehicle = line?.vehicles.find((entry) => entry.id === vehicleId) ?? line?.vehicles[0];
  const [expanded, setExpanded] = useState(false);
  if (!line || !vehicle) return <Screen><Back /><Text style={s.heading}>Vehicle not found</Text></Screen>;
  const nextIndex = line.stops.findIndex((stop) => stop.name === vehicle.next);
  return <Screen>
    <View style={[s.hero, s.dark]}><Back label={line.id + ' · ' + line.to} light /></View>
    <RouteMap expanded={expanded} onToggle={() => setExpanded(!expanded)} />
    <View style={s.between}><Text style={s.heading}>Live journey</Text><Text style={s.green}>●  Sample trip</Text></View>
    <Text style={s.secondary}>Vehicle {vehicle.id} · {vehicle.speed} km/h · {vehicle.stop} of 28 stops</Text>
    <Progress stop={vehicle.stop} />
    {line.stops.slice(Math.max(0, nextIndex - 1)).map((stop) => <FeedbackPressable accessibilityRole="button" key={stop.id} onPress={() => router.push({ pathname: '/station/[id]', params: { id: stop.id } })} style={[s.stopRow, stop.name === vehicle.next && s.status]}>
      <View style={s.stopDot} /><Text style={[s.title, s.grow]}>{stop.name}</Text><Text style={s.green}>{stop.name === vehicle.next ? 'Next' : stop.minutes < line.stops[nextIndex]?.minutes ? 'Passed' : stop.minutes + 'm'}</Text>
    </FeedbackPressable>)}
  </Screen>;
}

const s = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f8f8f8' },
  page: { paddingHorizontal: 14, width: '100%', maxWidth: 520, alignSelf: 'center', gap: 10 },
  section: { gap: 10 },
  dark: { backgroundColor: '#202020' },
  hero: { paddingHorizontal: 14, paddingVertical: 12, gap: 10, borderRadius: 18 },
  hit: { minHeight: 44, minWidth: 44, justifyContent: 'center' },
  heading: { fontSize: 24, color: '#202020', fontWeight: '800' },
  heroTitle: { fontSize: 19, fontWeight: '800', color: '#202020' },
  title: { color: '#202020', fontSize: 15, fontWeight: '700' },
  caption: { color: '#5e625f', fontSize: 10 },
  secondary: { color: '#5e625f', fontSize: 12 },
  muted: { fontSize: 11, color: '#d2d3d1' },
  white: { color: '#fff', fontWeight: '700' },
  green: { color: '#18734a', fontSize: 12, fontWeight: '600' },
  liveGreen: { color: '#77dab0', fontSize: 12, fontWeight: '600' },
  blue: { color: '#245ba7', fontWeight: '600' },
  amber: { color: '#925800', fontSize: 12 },
  row: { flexDirection: 'row', alignItems: 'center', gap: 9 },
  between: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 7 },
  grow: { flex: 1, gap: 3 },
  stat: { flex: 1, backgroundColor: '#323232', padding: 7, borderRadius: 8, alignItems: 'center', gap: 4 },
  status: { padding: 9, backgroundColor: '#deece2', borderRadius: 8 },
  map: { height: 174, borderRadius: 16, overflow: 'hidden' },
  expanded: { height: 285 },
  mapLive: { position: 'absolute', left: 10, top: 10, backgroundColor: '#fff', padding: 6, borderRadius: 10 },
  mapButton: { position: 'absolute', bottom: 8, right: 8, justifyContent: 'center', alignItems: 'center', width: 44, height: 44, backgroundColor: '#fff', borderRadius: 12 },
  tabs: { flexDirection: 'row', padding: 3, borderRadius: 10, backgroundColor: '#eaeaea', gap: 3 },
  tab: { flex: 1, minHeight: 44, borderRadius: 8, justifyContent: 'center', alignItems: 'center' },
  tabText: { fontSize: 13, fontWeight: '700', color: '#343434' },
  chip: { minWidth: 36, alignItems: 'center', justifyContent: 'center', borderRadius: 8, paddingHorizontal: 8, paddingVertical: 6, backgroundColor: '#3366b5' },
  chipText: { color: '#fff', fontSize: 16, fontWeight: '800' },
  input: { paddingVertical: 12, paddingHorizontal: 14, borderRadius: 10, backgroundColor: '#eaeaea', fontSize: 15, color: '#202020' },
  card: { padding: 12, gap: 8, backgroundColor: '#ececec', borderRadius: 12 },
  arrival: { backgroundColor: '#fff', borderWidth: 1, borderColor: '#ededed' },
  stopRow: { flexDirection: 'row', alignItems: 'center', gap: 11, minHeight: 53, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#dedede' },
  stopDot: { width: 10, height: 10, marginHorizontal: 3, borderRadius: 5, borderColor: '#3266b6', borderWidth: 2, backgroundColor: '#fff' },
  schedule: { padding: 11, borderRadius: 7 },
  soft: { backgroundColor: '#ececec' },
  progress: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', paddingVertical: 6 },
  tick: { width: 6, height: 6, borderRadius: 3, backgroundColor: '#bcbcbc' },
  tickActive: { backgroundColor: '#3266b6' },
  filters: { gap: 6 },
  filter: { backgroundColor: '#e4ebf4', borderRadius: 9, paddingHorizontal: 10, paddingVertical: 9 },
});
