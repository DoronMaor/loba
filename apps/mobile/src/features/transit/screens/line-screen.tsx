import { stopIndexById } from '../lib/stop-index';
import { AtlasAction, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t } from '@/components/ui/fold-atlas';
import { BackButton } from '@/components/ui/back-button';
import { GhostMapDetail } from '@/components/ui/ghost-loader';
import { playHaptic } from '@/components/ui/selection-feedback';
import { useFavorite } from '@/features/profile/hooks/use-rider-profile';
import { typeSize } from '@/theme/typography';
import { ServiceBadge } from '@/components/transit/service-badge';
import { ExpandMapButton, FavoriteMapButton } from '../components/map-actions';
import { SelectionOption } from '@/components/ui/selection-option';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { ScrollView, StyleSheet, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { type LineParams } from '@/services/planning/planning';
import { Screen } from '@/components/ui/screen';
import { Icon } from '@/components/icons/icon';
import { atlas, colors, radii, spacing, typography, buttons } from '@/theme/index';
import { LineMap } from '../components/line-map';
import { LineStops, usePassages } from '../components/line-stops';
import { useMorph } from '@/animations/use-morph';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { getLineService } from '@/services/transit/line-service';
import { useQuery } from '@tanstack/react-query';
import { TransitTabs } from './transit-map-screen';
import { Timetable } from '../components/departure-timetable';
import { modeName } from '@/i18n/transport-copy';

const tabs = ['Stops', 'Departures', 'Vehicles'] as const;
type Tab = (typeof tabs)[number];

function LineDepartures({ lineId, stopId, reverse }: { lineId: string; stopId: string; reverse: boolean }) {
  const rows = usePassages(lineId, stopId, reverse);
  return rows.length ? <Timetable rows={rows} /> : <Text style={styles.muted}>{t('Departure times unavailable for this stop.','זמני היציאה מתחנה זו אינם זמינים.')}</Text>;
}

export function LineScreen() {
  const { id, routeId, legId, pickup, departure, direction: initialDirection } = useLocalSearchParams<LineParams & { direction?: string }>();
  const [tab, setTab] = useState<Tab>('Stops');
  const [expanded, setExpanded] = useState(false);
  const [reverse, setReverse] = useState(initialDirection === 'reverse');
  const [saved, toggleFavorite] = useFavorite('line', id);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const { top } = useSafeAreaInsets();
  const morph = useMorph();
  const direction = reverse ? 'reverse' : 'forward';
  const query = useQuery({ queryKey: ['transit','line-service',id,routeId,legId,pickup,departure,direction],
    queryFn: () => getLineService({id, routeId, legId, pickup, departure}, direction) });
  const service = query.data;
  const line = service?.line;
  if (query.isPending) {
    return (
      <Screen backFallback="/search" showBack>
        <GhostMapDetail accessibilityLabel={t('Loading line…','הקו בטעינה…')} />
      </Screen>
    );
  }
  if (query.isError && !service) return (
    <Screen backFallback="/search" title={t('Could not load line','טעינת הקו נכשלה')}>
      <AtlasAction secondary label={t('Retry loading line','טעינה מחדש של הקו')} onPress={() => { void query.refetch(); }} />
    </Screen>
  );

  if (!line) return (
    <Screen backFallback="/search" title={t('Line not found','הקו לא נמצא')}>
      <Text style={styles.muted}>{t('Return to search to choose another line.','אפשר לחזור לחיפוש ולבחור קו אחר.')}</Text>
    </Screen>
  );

  const stops = line.stops;
  const highlight = service?.highlight;
  const selected = tab === 'Departures'
    ? stops[stopIndexById(stops, selectedStopId)] ?? (highlight && stops[highlight.board]) ?? stops[0]
    : undefined;
  const focusedStop = tab === 'Departures' ? selected?.id : tab === 'Stops' ? selectedStopId : undefined;
  const vehicles = line.vehicles;
  const destination = line.to;

  return (
    <Screen variant="floating" showBack={false} backFallback="/search" contentStyle={[styles.content, styles.screenTop]}>
      <Animated.View layout={morph.layout} style={[styles.map, { height: (expanded ? 290 : 156) + top }]}>
        <LineMap expanded={expanded} line={line} highlight={highlight} selectedId={focusedStop} />
        <View pointerEvents="box-none" style={[styles.mapHeader, { top: top + 8 }]}>
          <BackButton floating={false} fallbackHref="/search" style={styles.mapButton} />
          <FavoriteMapButton kind="line" favorite={saved} onPress={toggleFavorite} />
        </View>
        <ExpandMapButton expanded={expanded} onPress={() => setExpanded(!expanded)} />
      </Animated.View>
      <View style={styles.headingRow}>
        <ServiceBadge mode={line.mode} line={line.id} variant="heading" />
        <View style={styles.stopName}>
          <AtlasHeading compact eyebrow={t('Toward','לכיוון')} title={destination} />
          <Text style={styles.muted}>{`${t('From','מ־')} ${line.from} · ${line.operator ? line.operator + ' · ' : ''} ${modeName(line.mode)} · ${stops.length} ${t('stops','תחנות')}`}</Text>
        </View>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Reverse direction','החלפת כיוון')} accessibilityHint={t('Show the line toward ','הצגת הקו לכיוון ') + line.from} style={styles.direction}
          onPress={() => { playHaptic('selection'); setReverse(!reverse); setSelectedStopId(undefined); }}>
          <Icon name="swap" size={20} />
        </FeedbackPressable>
      </View>
      <AtlasNote>{t('Simulated times','הזמנים בהדמיה')}</AtlasNote>
      {service?.missingContext && <Text style={styles.muted}>{t('Your planned ride is unavailable. Showing the line.','הנסיעה שתוכננה אינה זמינה. הקו המלא מוצג.')}</Text>}
        <TransitTabs labels={tabs} value={tab} select={setTab} />
        {tab === 'Stops' && <View>
          <AtlasRule />
          <LineStops line={line} stops={stops} highlight={highlight} passages={service?.passages} selectedId={selectedStopId} onSelect={setSelectedStopId}
            reverse={reverse} onTimetable={(stopId) => { setSelectedStopId(stopId); setTab('Departures'); }} />
        </View>}
        {tab === 'Departures' && <View style={styles.section}>
          <Text accessibilityRole="header" style={styles.label}>{t('Departure stop','תחנת יציאה')}</Text>
          <Text style={styles.muted}>{t('Next times · Simulated','הזמנים הבאים · הדמיה')}</Text>
          <ScrollView horizontal showsHorizontalScrollIndicator={false} contentContainerStyle={styles.stopChoices}>
            {stops.map((stop) => (
              <SelectionOption key={stop.id} selected={selected?.id === stop.id} onPress={() => setSelectedStopId(stop.id)} style={styles.stopChoice}>
                {(color) => <Text style={[styles.link, { color }]}>{stop.name}</Text>}
              </SelectionOption>
            ))}
          </ScrollView>
          {selected && service?.passages && (service.passages[selected.id]?.length
            ? <Timetable rows={service.passages[selected.id]} />
            : <Text style={styles.muted}>{t('Departure times unavailable for this stop.','זמני היציאה מתחנה זו אינם זמינים.')}</Text>)}
          {selected && !service?.passages && <LineDepartures lineId={line.id} stopId={selected.id} reverse={reverse} />}
        </View>}
        {tab === 'Vehicles' && <View style={styles.section}>
          {vehicles.map((vehicle) => (
            <FeedbackPressable key={vehicle.id} accessibilityRole="button" accessibilityLabel={t('View simulated ','הצגת הדמיה של ') + modeName(line.mode).toLowerCase() + ' ' + vehicle.id + t(', next stop ',', התחנה הבאה ') + vehicle.next + ', ' + vehicle.status} onPress={() => router.push({ pathname: '/lines/[id]/journey', params: { id: line.id, vehicle: vehicle.id } })} style={styles.vehicle}>
              <View style={styles.headingRow}>
                <View style={styles.stopName}><Text style={styles.label}>{vehicle.next}</Text><Text style={styles.muted}>{t('Next stop · Simulated vehicle','התחנה הבאה · רכב בהדמיה')} {vehicle.id}</Text></View>
                <Text style={styles.link}>{vehicle.status}</Text>
              </View>
              <View style={styles.headingRow}><Text style={styles.muted}>{vehicle.speed} {t('km/h','קמ״ש')}</Text><Text style={styles.link}>{t('View vehicle','פרטי הרכב')}</Text></View>
            </FeedbackPressable>
          ))}
          {!vehicles.length && <Text style={styles.muted}>{t('No vehicle positions available.','אין נתוני מיקום לרכבים.')}</Text>}
        </View>}
    </Screen>
  );
}

const styles = StyleSheet.create({
  content: { paddingHorizontal: atlas.gutter, backgroundColor: atlas.paper, gap: atlas.rowGap },
  screenTop: { paddingTop: 0 },
  map: { height: 156, marginHorizontal: -atlas.gutter, borderRadius: 0, overflow: 'hidden', backgroundColor: colors.mapBg, justifyContent: 'flex-end', alignItems: 'flex-end', padding: spacing.xs },
  mapHeader: { position: 'absolute', start: 0, end: 0, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', paddingHorizontal: 16 },
  mapButton: { ...buttons.iconCircle, width: 48, height: 48, borderRadius: radii.pill, backgroundColor: colors.glassSurface, borderWidth: 1, borderColor: colors.glassBorder, paddingEnd: 0, boxShadow: `0px 4px 12px ${colors.shadowLight}` },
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
  vehicle: { paddingVertical: spacing.md, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
});
