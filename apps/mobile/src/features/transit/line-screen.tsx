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
import { type LineParams } from '@/api/planning';
import { Screen } from '@/components/screen';
import { Icon } from '@/components/icon';
import { colors, radii, spacing, typography, buttons } from '@/theme';
import { LineMap } from './line-map';
import { LineStops, usePassages } from './line-stops';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { getLineService } from '@/api/line-service';
import { useQuery } from '@tanstack/react-query';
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
  const { id, routeId, legId, pickup, departure, direction: initialDirection } = useLocalSearchParams<LineParams & { direction?: string }>();
  const [tab, setTab] = useState<Tab>('Stops');
  const [expanded, setExpanded] = useState(false);
  const [reverse, setReverse] = useState(initialDirection === 'reverse');
  const [saved, toggleFavorite] = useFavorite('line', id);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const morph = useMorph();
  const direction = reverse ? 'reverse' : 'forward';
  const query = useQuery({ queryKey: ['transit','line-service',id,routeId,legId,pickup,departure,direction],
    queryFn: () => getLineService({id, routeId, legId, pickup, departure}, direction) });
  const service = query.data;
  const line = service?.line;
  if (query.isPending || query.isError) return <Screen backFallback="/search" title={query.isError ? 'Could not load line' : 'Loading line…'}>{null}</Screen>;

  if (!line) return (
    <Screen backFallback="/search" title="Line not found">
      <Text style={styles.muted}>Return to search to choose another line.</Text>
    </Screen>
  );

  const stops = line.stops;
  const highlight = service?.highlight;
  const selected = stops.find(s => s.id === selectedStopId) ?? (highlight && stops[highlight.board]) ?? stops[0];
  const focusedStop = tab === 'Departures' ? selected?.id : tab === 'Stops' ? selectedStopId : undefined;
  const vehicles = line.vehicles;
  const destination = line.to;

  return (
    <Screen variant="floating" backFallback="/search" contentStyle={styles.content}>
      <Animated.View layout={morph.layout} style={[styles.map, expanded && styles.mapExpanded]}>
        <LineMap expanded={expanded} line={line} highlight={highlight} selectedId={focusedStop} />
        <FavoriteMapButton kind="line" favorite={saved} onPress={toggleFavorite} style={styles.favorite} />
        <ExpandMapButton expanded={expanded} onPress={() => setExpanded(!expanded)} />
      </Animated.View>
      <View style={styles.headingRow}>
        <ServiceBadge mode={line.mode} line={line.id} variant="heading" />
        <View style={styles.stopName}>
          <Text accessibilityRole="header" style={styles.title}>{destination}</Text>
          <Text style={styles.muted}>{`From ${line.from} · ${line.operator ? line.operator + ' · ' : ''} ${transportLabels[line.mode]} · ${stops.length} stops`}</Text>
        </View>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Reverse direction" style={styles.direction}
          onPress={() => { setReverse(!reverse); setSelectedStopId(undefined); }}>
          <Icon name="swap" size={20} />
        </FeedbackPressable>
      </View>
      <Text style={styles.muted}>Sample service · Simulated times</Text>
      {service?.missingContext && <Text style={styles.muted}>Your planned ride is unavailable. Showing the line.</Text>}
        <TransitTabs labels={tabs} value={tab} select={setTab} />
        {tab === 'Stops' && <View>
          <LineStops line={line} stops={stops} highlight={highlight} passages={service?.passages} selectedId={selectedStopId} onSelect={setSelectedStopId}
            reverse={reverse} onTimetable={(stopId) => { setSelectedStopId(stopId); setTab('Departures'); }} />
        </View>}
        {tab === 'Departures' && <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.label}>Departure stop</Text>
          <Text style={styles.muted}>Next times · Simulated</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stopChoices}>
            {stops.map((stop) => (
              <SelectionOption key={stop.id} selected={selected?.id === stop.id} onPress={() => setSelectedStopId(stop.id)} style={styles.stopChoice}>
                {(color) => <Text style={[styles.link, { color }]}>{stop.name}</Text>}
              </SelectionOption>
            ))}
          </ScrollView>
          {selected && service?.passages && (service.passages[selected.id]?.length
            ? <Timetable rows={service.passages[selected.id]} />
            : <Text style={styles.muted}>No scheduled departures for this stop.</Text>)}
          {selected && !service?.passages && <LineDepartures lineId={line.id} stopId={selected.id} reverse={reverse} />}
        </View>}
        {tab === 'Vehicles' && <View style={styles.section}>
          {vehicles.map((vehicle) => (
            <FeedbackPressable key={vehicle.id} accessibilityRole="button" accessibilityLabel={`View simulated ${transportLabels[line.mode].toLowerCase()} ${vehicle.id}, next stop ${vehicle.next}, ${vehicle.status}`} onPress={() => router.push({ pathname: '/lines/[id]/journey', params: { id: line.id, vehicle: vehicle.id } })} style={styles.vehicle}>
              <View style={styles.headingRow}>
                <View style={styles.stopName}><Text style={styles.label}>{vehicle.next}</Text><Text style={styles.muted}>Next stop · Simulated vehicle {vehicle.id}</Text></View>
                <Text style={styles.link}>{vehicle.status}</Text>
              </View>
              <View style={styles.headingRow}><Text style={styles.muted}>{vehicle.speed} km/h</Text><Text style={styles.link}>View vehicle</Text></View>
            </FeedbackPressable>
          ))}
          {!vehicles.length && <Text style={styles.muted}>No vehicle positions available.</Text>}
        </View>}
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
  link: { ...typography.body, fontSize: typeSize.description },
  section: { gap: spacing.sm },
  stopName: { flex: 1, gap: 3 },
  label: typography.body,
  stopChoices: { gap: spacing.xs },
  stopChoice: { ...buttons.secondary, paddingHorizontal: spacing.sm },
  vehicle: { padding: spacing.md, backgroundColor: colors.surface, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border },
});
