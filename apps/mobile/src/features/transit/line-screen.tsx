import { useFavorite } from '@/features/profile/use-rider-profile';
import { typeSize } from '@/theme/typography';
import { ServiceBadge } from '@/components/service-badge';
import { ExpandMapButton, FavoriteMapButton } from './map-actions';
import { SelectionOption } from '@/components/selection-option';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { planningClient, type LineParams } from '@/api/planning';
import { Screen } from '@/components/screen';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography, buttons } from '@/theme';
import { LineMap } from './line-map';
import { LineStops, usePassages } from './line-stops';
import { LineRide } from './line-ride';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { transitReader } from '@/api/transit-reader';
import { useQuery } from '@tanstack/react-query';
import { TransitTabs } from './transit-map-screen';
import { Timetable } from './transit-screens';
import { transportColors, transportLabels } from '@/api/transport-mode';

const tabs = ['Stops', 'Departures', 'Vehicles'] as const;
type Tab = (typeof tabs)[number];

function LineDepartures({ lineId, stopId, reverse }: { lineId: string; stopId: string; reverse: boolean }) {
  const rows = usePassages(lineId, stopId, reverse);
  return rows.length ? <Timetable rows={rows} /> : <Text style={styles.muted}>No scheduled departures for this stop.</Text>;
}

export function LineScreen() {
  const { id, routeId, legId, pickup, departure } = useLocalSearchParams<LineParams>();
  const context = useQuery({ queryKey: ['planning', 'line-context', id, routeId, legId, pickup, departure],
    queryFn: async () => (await planningClient.getLineContext({id, routeId, legId, pickup, departure})) ?? null, enabled: !!routeId });
  const ride = context.data;
  const [pattern, setPattern] = useState<'planned' | 'catalog'>('planned');
  const [tab, setTab] = useState<Tab>('Stops');
  const [expanded, setExpanded] = useState(false);
  const [reverse, setReverse] = useState(false);
  const [saved, toggleFavorite] = useFavorite('line', id);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const morph = useMorph();
  const direction = reverse ? 'reverse' : 'forward';
  const query = useQuery({ queryKey: ['transit','line',id,direction], queryFn: () => transitReader.getLineDirection(id, direction) });
  const line = query.data;
  if (query.isPending || query.isError) return <Screen backFallback="/search" title={query.isError ? 'Could not load line' : 'Loading line…'}>{null}</Screen>;

  if (!line) return (
    <Screen backFallback="/search" title="Line not found">
      <Text style={styles.muted}>Return to search to choose another line.</Text>
    </Screen>
  );

  const stops = line.stops;
  const sameDirection = ride?.lineId === line.id && ride.directionId === line.direction;
  const matches = sameDirection && ride.patternId === line.patternId && stops.length === ride.stops.length &&
    ride.stops.every((s, i) => s.catalogStationId === stops[i].id);
  const plannedList = sameDirection && !matches && pattern === 'planned';
  const highlight = ride && sameDirection ? {board: ride.board, exit: ride.exit, boardAt: ride.leg.boardAt, alightAt: ride.leg.alightAt} : undefined;
  const displayStops = ride && plannedList ? ride.stops.map(s => ({
    id: s.occurrenceId, name: s.name, stationId: s.catalogStationId ?? null,
  })) : stops;
  const selected = stops.find((stop) => stop.id === selectedStopId) ?? (matches ? stops[ride.board] : undefined) ?? stops[0];
  const focusedStop = tab === 'Departures' ? selected?.id : tab === 'Stops' ? selectedStopId : undefined;
  const vehicles = line.vehicles;
  const color = transportColors[line.mode];
  const destination = line.to;

  return (
    <Screen variant="floating" backFallback="/search" contentStyle={styles.content}>
      <Animated.View layout={morph.layout} style={[styles.map, expanded && styles.mapExpanded]}>
        <LineMap line={line} highlight={matches ? highlight : undefined} selectedId={focusedStop} />
        <FavoriteMapButton kind="line" favorite={saved} onPress={toggleFavorite} style={styles.favorite} />
        <ExpandMapButton expanded={expanded} onPress={() => setExpanded(!expanded)} />
      </Animated.View>
      <View style={styles.headingRow}>
        <ServiceBadge mode={line.mode} line={line.id} variant="heading" />
        <View style={styles.stopName}>
          <Text accessibilityRole="header" style={styles.title}>{destination}</Text>
          <Text style={styles.muted}>{`From ${line.from} · ${line.operator} · ${transportLabels[line.mode]} · ${stops.length} stops`}</Text>
        </View>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Reverse direction" style={styles.direction}
          onPress={() => { setReverse(!reverse); setSelectedStopId(undefined); }}>
          <Icon name="swap" size={20} />
        </FeedbackPressable>
      </View>
      <Text style={styles.muted}>Sample service · Simulated times</Text>
      {ride && <LineRide ride={ride} color={color} />}
      {routeId && !ride && !context.isPending && <Text style={styles.muted}>Your planned ride is unavailable. Showing the line.</Text>}
      {ride && !matches && <Text style={styles.muted}>{sameDirection
        ? 'Map, departures and vehicles show the catalog service. Your planned service uses a different stop pattern.'
        : 'Showing the other direction. Switch back to see your planned stops.'}</Text>}
        <TransitTabs labels={tabs} value={tab} select={setTab} />
        {tab === 'Stops' && <Animated.View key="stops" entering={morph.entering}>
          {ride && sameDirection && !matches && <View style={styles.choices}>{(['planned','catalog'] as const).map(value =>
            <SelectionOption key={value} selected={pattern === value} style={styles.stopChoice} onPress={() => {setPattern(value); setSelectedStopId(undefined);}}>
              {color => <Text style={[styles.link,{color}]}>{value === 'planned' ? 'Planned service' : 'Catalog service'}</Text>}
            </SelectionOption>)}</View>}
          <LineStops line={line} stops={displayStops} highlight={(plannedList || matches) ? highlight : undefined} selectedId={selectedStopId} onSelect={setSelectedStopId}
            reverse={reverse} onTimetable={(stopId) => { setSelectedStopId(stopId); setTab('Departures'); }} />
        </Animated.View>}
        {tab === 'Departures' && <Animated.View key="departures" entering={morph.entering} style={styles.section}>
          <Text accessibilityRole="header" style={styles.label}>Departure stop</Text>
          <Text style={styles.muted}>Next times · Simulated</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stopChoices}>
            {stops.map((stop) => (
              <SelectionOption key={stop.id} selected={selected?.id === stop.id} onPress={() => setSelectedStopId(stop.id)} style={styles.stopChoice}>
                {(color) => <Text style={[styles.link, { color }]}>{stop.name}</Text>}
              </SelectionOption>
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
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: spacing.md, gap: spacing.sm },
  map: { height: 156, borderRadius: radii.lg, overflow: 'hidden', backgroundColor: colors.mapBg, justifyContent: 'flex-end', alignItems: 'flex-end', padding: spacing.xs },
  mapExpanded: { height: 290 },
  favorite: { position: 'absolute', top: spacing.xs, end: spacing.xs },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm, paddingVertical: spacing.xs },
  title: typography.sectionTitle,
  muted: { ...typography.description, fontSize: typeSize.label, flexShrink: 1 },
  direction: { ...buttons.iconCircle, width: 44, height: 44, borderRadius: radii.pill },
  choices: { flexDirection: 'row', flexWrap: 'wrap', gap: spacing.xs, marginBottom: spacing.sm },
  link: { ...typography.body, fontSize: typeSize.description },
  section: { gap: spacing.sm },
  stopName: { flex: 1, gap: 3 },
  label: typography.body,
  stopChoices: { gap: spacing.xs },
  stopChoice: { ...buttons.secondary, paddingHorizontal: spacing.sm },
  vehicle: { padding: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
});
