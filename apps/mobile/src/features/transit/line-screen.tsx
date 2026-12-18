import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Polyline } from 'react-native-svg';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { getTransitServiceDay, transitApi } from '@/api/transit';
import { TransitMapScreen, TransitTabs } from './transit-map-screen';
import { Timetable } from './transit-screens';
import { transportLabels } from './transit-search-screen';

const tabs = ['Stops', 'Departures', 'Vehicles'] as const;
type Tab = (typeof tabs)[number];

export function LineScreen() {
  const { id } = useLocalSearchParams<{ id: string }>();
  const { top } = useSafeAreaInsets();
  const [tab, setTab] = useState<Tab>('Stops');
  const [expanded, setExpanded] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [saved, setSaved] = useState(false);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const morph = useMorph();
  const line = transitApi.getLine(id);

  if (!line) return (
    <View style={[styles.missing, { paddingTop: top + 12 }]}>
      <FeedbackPressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/search')}><Text style={styles.link}>‹  Back</Text></FeedbackPressable>
      <Text style={styles.title}>Line not found</Text>
    </View>
  );

  const stops = reverse ? [...line.stops].reverse() : line.stops;
  const selected = stops.find((stop) => stop.id === selectedStopId) ?? stops[0];
  const departures = tab === 'Departures' && selected ? transitApi.getStationTimetable(selected.id, getTransitServiceDay(), reverse, line.id) : [];
  const focusedStop = tab === 'Departures' ? selected : undefined;

  return (
    <TransitMapScreen kind="line" favorite={saved} onFavorite={() => setSaved(!saved)} map={
      <Animated.View layout={morph.layout} style={[styles.map, expanded && styles.mapExpanded]}>
        <View pointerEvents="none" style={StyleSheet.absoluteFill} accessible accessibilityLabel={'Map of line ' + line.id}>
          <Svg width="100%" height="100%" viewBox="0 0 400 170" preserveAspectRatio="xMidYMid meet">
            <Polyline points={line.mapPoints.map(({ x, y }) => x + ',' + y).join(' ')} stroke="#fff" strokeWidth={9} strokeLinejoin="round" strokeLinecap="round" fill="none" />
            <Polyline points={line.mapPoints.map(({ x, y }) => x + ',' + y).join(' ')} stroke={line.color} strokeWidth={5} strokeLinejoin="round" strokeLinecap="round" fill="none" />
            {line.mapPoints.map((point) => (
              <Circle key={point.stopId} cx={point.x} cy={point.y} r={focusedStop?.id === point.stopId ? 8 : 4.5} stroke={line.color} strokeWidth={2.5} fill={focusedStop?.id === point.stopId ? line.color : '#fff'} />
            ))}
          </Svg>
        </View>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse map' : 'Expand map'} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.mapToggle}>
          <Text style={styles.link}>{expanded ? 'Collapse' : 'Expand map'}</Text>
        </FeedbackPressable>
      </Animated.View>
    }>
      <View style={styles.headingRow}>
        <Text accessibilityRole="header" style={styles.title}>{reverse ? line.to : line.from} → {reverse ? line.from : line.to}</Text>
        <Text style={[styles.badge, { backgroundColor: line.color }]}>{line.id}</Text>
      </View>
      <View style={styles.headingRow}>
        <Text style={styles.muted}>{line.operator} · {transportLabels[line.mode]} · {stops.length} {stops.length === 1 ? 'stop' : 'stops'}</Text>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Reverse direction" style={styles.direction} onPress={() => { setReverse(!reverse); setSelectedStopId(undefined); }}>
          <Text style={styles.link}>Reverse ⇄</Text>
        </FeedbackPressable>
      </View>
      <TransitTabs labels={tabs} value={tab} select={setTab} />
      {tab === 'Stops' && <Animated.View key="stops" layout={morph.layout} entering={morph.entering} exiting={morph.exiting}>
        {stops.map((stop) => (
          <FeedbackPressable key={stop.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/station/[id]', params: { id: stop.id } })} style={styles.stop}>
            <View style={[styles.node, { borderColor: line.color }]} />
            <View style={styles.stopName}><Text style={styles.label}>{stop.name}</Text><Text style={styles.muted}>Stop {stop.number}</Text></View>
            <Text style={styles.arrow}>›</Text>
          </FeedbackPressable>
        ))}
      </Animated.View>}
      {tab === 'Departures' && <Animated.View key="departures" layout={morph.layout} entering={morph.entering} exiting={morph.exiting} style={styles.section}>
        <Text accessibilityRole="header" style={styles.label}>Departure stop</Text>
        <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stopChoices}>
          {stops.map((stop) => (
            <FeedbackPressable key={stop.id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === stop.id }} onPress={() => setSelectedStopId(stop.id)} style={[styles.stopChoice, selected?.id === stop.id && styles.selected]}>
              <Text style={styles.link}>{stop.name}</Text>
            </FeedbackPressable>
          ))}
        </ScrollView>
        {departures.length ? <Timetable rows={departures} /> : <Text style={styles.muted}>No scheduled departures for this stop.</Text>}
      </Animated.View>}
      {tab === 'Vehicles' && <Animated.View key="vehicles" layout={morph.layout} entering={morph.entering} exiting={morph.exiting} style={styles.section}>
        {line.vehicles.map((vehicle) => (
          <FeedbackPressable key={vehicle.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/lines/[id]/journey', params: { id: line.id, vehicle: vehicle.id } })} style={styles.vehicle}>
            <View style={styles.headingRow}>
              <View style={styles.stopName}><Text style={styles.label}>{vehicle.next}</Text><Text style={styles.muted}>Next stop · Vehicle {vehicle.id}</Text></View>
              <Text style={styles.link}>{vehicle.status}</Text>
            </View>
            <View style={styles.headingRow}><Text style={styles.muted}>{vehicle.speed} km/h</Text><Text style={styles.link}>View vehicle ›</Text></View>
          </FeedbackPressable>
        ))}
        {!line.vehicles.length && <Text style={styles.muted}>No vehicle positions available.</Text>}
      </Animated.View>}
    </TransitMapScreen>
  );
}

const styles = StyleSheet.create({
  missing: { flex: 1, gap: 12, paddingHorizontal: 18, backgroundColor: '#f9faf7' },
  map: { height: 160, justifyContent: 'flex-end', alignItems: 'flex-end', paddingHorizontal: 14, paddingBottom: 9 },
  mapExpanded: { height: 270 },
  mapToggle: { minHeight: 36, paddingHorizontal: 10, justifyContent: 'center', borderRadius: 13, backgroundColor: '#fff' },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, color: '#1d2922', fontSize: 23, fontWeight: '800' },
  badge: { color: 'white', fontSize: 15, fontWeight: '800', paddingHorizontal: 11, paddingVertical: 7, borderRadius: 9, overflow: 'hidden' },
  muted: { color: '#59675d', fontSize: 12, flexShrink: 1 },
  direction: { minHeight: 36, justifyContent: 'center' },
  link: { color: '#365844', fontSize: 12, fontWeight: '700' },
  section: { gap: 9 },
  stop: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 54, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: '#dce6dd' },
  node: { width: 11, height: 11, borderRadius: 6, borderWidth: 2, backgroundColor: '#fff' },
  stopName: { flex: 1, gap: 3 },
  label: { fontSize: 14, fontWeight: '800', color: '#25392d' },
  arrow: { fontSize: 21, color: '#43584b' },
  stopChoices: { gap: 6 },
  stopChoice: { paddingHorizontal: 10, minHeight: 36, justifyContent: 'center', borderRadius: 9, backgroundColor: '#edf1eb' },
  selected: { backgroundColor: '#dceadf' },
  vehicle: { gap: 8, padding: 11, backgroundColor: '#fff', borderRadius: 13, borderWidth: 1, borderColor: '#e5ebe3' },
});
