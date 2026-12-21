import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { getLineRide, type LineParams } from '@/api/planning';
import { Screen } from '@/components/screen';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography, buttons } from '@/theme';
import { LineMap } from './line-map';
import { LineStops, usePassages } from './line-stops';
import { LineRide } from './line-ride';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { transitApi } from '@/api/transit';
import { TransitTabs } from './transit-map-screen';
import { Timetable } from './transit-screens';
import { transportLabels } from '@/api/transport-mode';

const tabs = ['Stops', 'Departures', 'Vehicles'] as const;
type Tab = (typeof tabs)[number];

function LineDepartures({ lineId, stopId, reverse }: { lineId: string; stopId: string; reverse: boolean }) {
  const rows = usePassages(lineId, stopId, reverse);
  return rows.length ? <Timetable rows={rows} /> : <Text style={styles.muted}>No scheduled departures for this stop.</Text>;
}

export function LineScreen() {
  const { id, routeId, pickup, departure } = useLocalSearchParams<LineParams>();
  const ride = useMemo(() => getLineRide({ id, routeId, pickup, departure }), [id, routeId, pickup, departure]);
  const [browse, setBrowse] = useState(false);
  const personal = ride && !browse ? ride : undefined;
  const [tab, setTab] = useState<Tab>('Stops');
  const [expanded, setExpanded] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [saved, setSaved] = useState(false);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const morph = useMorph();
  const line = useMemo(() => transitApi.getLine(id), [id]);

  if (!line) return (
    <Screen backFallback="/search" title="Line not found">
      <Text style={styles.muted}>Return to search to choose another line.</Text>
    </Screen>
  );

  const stops = reverse ? [...line.stops].reverse() : line.stops;
  const selected = stops.find((stop) => stop.id === selectedStopId) ?? stops[0];
  const focusedStop = tab === 'Departures' ? selected?.id : tab === 'Stops' ? selectedStopId : undefined;
  const vehicles = reverse ? [] : line.vehicles.filter((vehicle) => stops.some((stop) => stop.name === vehicle.next));
  const color = line.mode === 'bus' ? colors.bus : colors.rail;
  const destination = reverse ? line.from : line.to;

  return (
    <Screen variant="floating" backFallback="/search" contentStyle={styles.content}>
      <Animated.View layout={morph.layout} style={[styles.map, expanded && styles.mapExpanded]}>
        <LineMap line={line} ride={personal} reverse={reverse} selectedId={focusedStop} />
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={saved ? 'Remove favorite line' : 'Favorite line'}
          accessibilityState={{ selected: saved }} onPress={() => setSaved(!saved)} style={styles.favorite}>
          <Text style={styles.star}>{saved ? '★' : '☆'}</Text>
        </FeedbackPressable>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={expanded ? 'Collapse map' : 'Expand map'} accessibilityState={{ expanded }} onPress={() => setExpanded(!expanded)} style={styles.mapToggle}>
          <Text style={styles.link}>{expanded ? 'Collapse' : 'Expand map'}</Text>
        </FeedbackPressable>
      </Animated.View>
      <View style={styles.headingRow}>
        <View style={[styles.badge, { backgroundColor: color }]}>
          <Icon name={line.mode} size={20} color={colors.white} />
          <Text style={styles.number}>{line.id}</Text>
        </View>
        <View style={styles.stopName}>
          <Text accessibilityRole="header" style={styles.title}>{personal ? personal.stops[personal.stops.length - 1] : destination}</Text>
          <Text style={styles.muted}>{personal ? `${transportLabels[line.mode]} · ${personal.stops.length} stops` :
            `From ${reverse ? line.to : line.from} · ${line.operator} · ${transportLabels[line.mode]} · ${stops.length} stops`}</Text>
        </View>
        {!personal && <FeedbackPressable accessibilityRole="button" accessibilityLabel="Reverse direction" style={styles.direction}
          onPress={() => { setReverse(!reverse); setSelectedStopId(undefined); }}>
          <Icon name="swap" size={20} />
        </FeedbackPressable>}
      </View>
      <Text style={styles.muted}>Sample service · Simulated times</Text>
      {ride && browse && <Text style={styles.muted}>This service has different stops from your planned ride.</Text>}
      {personal && <LineRide ride={personal} color={color} />}
      {ride && <FeedbackPressable accessibilityRole="button" style={styles.toggle}
        onPress={() => setBrowse(!browse)}>
        <Text style={styles.link}>{browse ? 'Return to your ride' : 'Other trips on line ' + line.id}</Text>
      </FeedbackPressable>}
      {!personal && <>
        <TransitTabs labels={tabs} value={tab} select={setTab} />
        {tab === 'Stops' && <Animated.View key="stops" entering={morph.entering}>
          <LineStops line={line} stops={stops} selectedId={selectedStopId} onSelect={setSelectedStopId}
            reverse={reverse} onTimetable={(stopId) => { setSelectedStopId(stopId); setTab('Departures'); }} />
        </Animated.View>}
        {tab === 'Departures' && <Animated.View key="departures" entering={morph.entering} style={styles.section}>
          <Text accessibilityRole="header" style={styles.label}>Departure stop</Text>
          <Text style={styles.muted}>Next times · Simulated</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stopChoices}>
            {stops.map((stop) => (
              <FeedbackPressable key={stop.id} accessibilityRole="button" accessibilityState={{ selected: selected?.id === stop.id }} onPress={() => setSelectedStopId(stop.id)} style={[styles.stopChoice, selected?.id === stop.id && styles.selected]}>
                <Text style={[styles.link, selected?.id === stop.id && styles.activeText]}>{stop.name}</Text>
              </FeedbackPressable>
            ))}
          </ScrollView>
          {selected && <LineDepartures lineId={line.id} stopId={selected.id} reverse={reverse} />}
        </Animated.View>}
        {tab === 'Vehicles' && <Animated.View key="vehicles" entering={morph.entering} style={styles.section}>
          {vehicles.map((vehicle) => (
            <FeedbackPressable key={vehicle.id} accessibilityRole="button" onPress={() => router.push({ pathname: '/lines/[id]/journey', params: { id: line.id, vehicle: vehicle.id } })} style={styles.vehicle}>
              <View style={styles.headingRow}>
                <View style={styles.stopName}><Text style={styles.label}>{vehicle.next}</Text><Text style={styles.muted}>Simulated vehicle {vehicle.id} · Next stop</Text></View>
                <Text style={styles.link}>{vehicle.status}</Text>
              </View>
              <View style={styles.headingRow}><Text style={styles.muted}>{vehicle.speed} km/h</Text><Text style={styles.link}>View vehicle</Text></View>
            </FeedbackPressable>
          ))}
          {!vehicles.length && <Text style={styles.muted}>No vehicle positions available.</Text>}
        </Animated.View>}
      </>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  map: { height: 156, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.mapBg, justifyContent: 'flex-end', alignItems: 'flex-end', padding: spacing.xs },
  mapExpanded: { height: 290 },
  favorite: { ...buttons.iconCircle, position: 'absolute', top: spacing.xs, end: spacing.xs },
  star: { fontSize: 21, color: colors.ink },
  mapToggle: { ...buttons.secondary, backgroundColor: colors.surface, borderRadius: radii.pill },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  title: typography.sectionTitle,
  badge: { flexDirection: 'row', alignItems: 'center', gap: 4, paddingHorizontal: spacing.sm, paddingVertical: 8, borderRadius: radii.sm },
  number: { ...typography.cardTitle, color: colors.white },
  muted: { ...typography.description, fontSize: 13, flexShrink: 1 },
  direction: { ...buttons.iconCircle, width: 44, height: 44, borderRadius: radii.pill },
  toggle: buttons.secondary,
  link: { ...typography.body, fontSize: 14 },
  section: { gap: spacing.sm },
  stopName: { flex: 1, gap: 3 },
  label: typography.body,
  stopChoices: { gap: spacing.xs },
  stopChoice: { ...buttons.secondary, paddingHorizontal: spacing.sm },
  selected: { backgroundColor: colors.darkElevated },
  activeText: { color: colors.white },
  vehicle: { padding: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
});
