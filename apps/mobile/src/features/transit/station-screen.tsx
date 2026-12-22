import { useFavorite } from '@/features/profile/use-rider-profile';
import { AnimatedAppText } from '@/components/animated-app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionOption } from '@/components/selection-option';
import { colors } from '@/theme';
import { useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMorph } from '@/animations/use-morph';
import { getTransitServiceDay, transitApi } from '@/api/transit';
import { StationSign } from '@/components/station-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { TransitMapScreen, TransitTabs } from './transit-map-screen';
import { Timetable } from './transit-screens';
import { transportColors, transportLabels } from '@/api/transport-mode';

const weekday = new Intl.DateTimeFormat('en', { weekday: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat('en', { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

function dateAt(today: string, offset: number) {
  const date = new Date(today + 'T00:00:00Z');
  date.setUTCDate(date.getUTCDate() + offset);
  return date;
}

function StationDates({ value, onSelect, today }: { value: number; onSelect: (offset: number) => void; today: string }) {
  const start = Math.floor(value / 7) * 7;
  return (
    <View style={styles.dates}>
      <View style={styles.dateHeader}>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Previous date" disabled={value === 0} onPress={() => onSelect(value - 1)} style={[styles.dateArrow, value === 0 && styles.disabled]}><Text style={styles.arrow}>‹</Text></FeedbackPressable>
        <Text accessibilityLiveRegion="polite" style={styles.dateTitle}>{fullDate.format(dateAt(today, value))}</Text>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Next date" onPress={() => onSelect(value + 1)} style={styles.dateArrow}><Text style={styles.arrow}>›</Text></FeedbackPressable>
      </View>
      <View style={styles.week}>
        {Array.from({ length: 7 }, (_, index) => {
          const offset = start + index;
          const date = dateAt(today, offset);
          return (
            <SelectionOption key={offset} accessibilityLabel={fullDate.format(date)} selected={value === offset} onPress={() => onSelect(offset)} style={styles.day}>
              {(color) => <>
                <Text style={[styles.dayLabel, { color }]}>{offset === 0 ? 'Today' : weekday.format(date)}</Text>
                <Text style={[styles.dayNumber, { color }]}>{date.getUTCDate()}</Text>
              </>}
            </SelectionOption>
          );
        })}
      </View>
    </View>
  );
}

export function StationScreen() {
  const { id, opposite: direction, timetable: timetableLine } = useLocalSearchParams<{ id: string; opposite?: string; timetable?: string }>();
  const { top } = useSafeAreaInsets();
  const [tab, setTab] = useState<'Arrivals' | 'Timetable'>(timetableLine ? 'Timetable' : 'Arrivals');
  const [line, setLine] = useState<string | undefined>(timetableLine);
  const [dayOffset, setDayOffset] = useState(0);
  const [opposite, setOpposite] = useState(direction === '1');
  const [saved, toggleFavorite] = useFavorite('station', id);
  const [showNumber, setShowNumber] = useState(false);
  const morph = useMorph();
  const station = transitApi.getStation(id, opposite);
  const today = getTransitServiceDay();
  const serviceDay = dateAt(today, dayOffset).toISOString().slice(0, 10);
  const timetable = tab === 'Timetable' ? transitApi.getStationTimetable(id, serviceDay, opposite, line) : [];

  function back() {
    if (router.canGoBack()) router.back();
    else router.replace('/search');
  }

  if (!station) return <View style={[styles.screen, { padding: 18, paddingTop: top + 12 }]}><FeedbackPressable accessibilityRole="button" onPress={back}><Text style={styles.title}>‹  Back</Text></FeedbackPressable><Text style={styles.title}>Stop not found</Text></View>;

  return (
    <TransitMapScreen center={station.coordinates} kind="stop" favorite={saved} onFavorite={toggleFavorite} map={
        <View style={styles.mapFocus} accessible accessibilityLabel={'Map centered on ' + station.name}>
          <View style={styles.halo}><View style={styles.stopMarker}><StationSign mode={station.mode} size={34} /></View></View>
        </View>
      }>
          <View style={styles.headingRow}>
            <Text accessibilityRole="header" style={styles.title}>{station.name}</Text>
            <FeedbackPressable accessibilityRole="button" accessibilityState={{ expanded: showNumber }} onPress={() => setShowNumber(!showNumber)} style={styles.number}><Text style={styles.numberText}>#{station.number}</Text></FeedbackPressable>
          </View>
          <View style={styles.headingRow}>
            <Text style={styles.muted}>{transportLabels[station.mode]} · {station.lineIds.join(' · ')}</Text>
            <FeedbackPressable accessibilityRole="button" onPress={() => setOpposite(!opposite)} style={styles.direction}>
              <Text style={styles.numberText}>{opposite ? 'Original stop' : 'Opposite stop'} ⇄</Text>
            </FeedbackPressable>
          </View>
          <Text style={styles.muted}>Sample station · Simulated times</Text>
          {showNumber && <AnimatedAppText entering={morph.entering} exiting={morph.exiting} accessibilityLiveRegion="polite" style={styles.stopInfo}>Stop number {station.number}</AnimatedAppText>}
          <TransitTabs labels={['Arrivals', 'Timetable']} value={tab} select={setTab} />

          {tab === 'Arrivals' ? <Animated.View key="arrivals" entering={morph.entering} style={styles.section}>
            {station.arrivals.map((arrival) => (
              <FeedbackPressable key={arrival.line} accessibilityRole="button" onPress={() => router.push({ pathname: '/lines/[id]', params: { id: arrival.line } })} style={styles.arrival}>
                <View style={styles.headingRow}>
                  <Text style={[styles.line, { backgroundColor: transportColors[station.mode] }]}>{arrival.line}</Text>
                  <View style={styles.arrivalDestination}><Text style={styles.arrivalTitle}>{arrival.name}</Text><Text style={styles.muted}>{arrival.via}</Text></View>
                  <Text style={styles.minutes}>{arrival.minutes}m</Text>
                </View>
                <View style={styles.headingRow}>
                  <Text style={arrival.minutes < 4 ? styles.amber : styles.green}>{arrival.catchability}</Text>
                  <Text style={styles.muted}>Following departure · {arrival.next} min</Text>
                </View>
              </FeedbackPressable>
            ))}
            {!station.arrivals.length && <Text style={styles.muted}>No upcoming arrivals.</Text>}
          </Animated.View> : <Animated.View key="timetable" entering={morph.entering} style={styles.section}>
            <StationDates today={today} value={dayOffset} onSelect={setDayOffset} />
            <View style={styles.filters}>
              {[undefined, ...station.lineIds].map((item) => (
                <SelectionOption key={item ?? 'all'} selected={item === line} onPress={() => setLine(item)} style={styles.filter}>
                  {(color) => <Text style={[styles.tabText, { color }]}>{item ?? 'All lines'}</Text>}
                </SelectionOption>
              ))}
            </View>
            {timetable.length ? <Timetable rows={timetable} /> : <Text style={styles.muted}>No scheduled departures for this date and line.</Text>}
          </Animated.View>}
    </TransitMapScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  arrow: { color: colors.ink, fontSize: typeSize.display, fontWeight: typeWeight.medium },
  mapFocus: { height: 160, alignItems: 'center', justifyContent: 'center' },
  halo: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.halo },
  stopMarker: { width: 49, height: 49, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: `0px 4px 16px ${colors.shadow}` },
  headingRow: { flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, color: colors.ink, fontSize: typeSize.displaySmall, fontWeight: typeWeight.extrabold },
  number: { minHeight: 35, paddingHorizontal: 10, borderRadius: 14, justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  numberText: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.hint },
  direction: { minHeight: 36, justifyContent: 'center' },
  stopInfo: { color: colors.inkMuted, backgroundColor: colors.surfaceMuted, padding: 8, borderRadius: 8 },
  muted: { fontSize: typeSize.hint, color: colors.inkSubtle, flexShrink: 1 },
  tabText: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  section: { gap: 9 },
  arrival: { borderRadius: 13, backgroundColor: colors.surface, borderWidth: 1, borderColor: colors.surfaceMuted, padding: 11, gap: 9 },
  arrivalDestination: { flex: 1, gap: 3 },
  arrivalTitle: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  line: { color: colors.white, paddingHorizontal: 8, paddingVertical: 6, borderRadius: 7, overflow: 'hidden', fontWeight: typeWeight.extrabold },
  minutes: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.sectionTitle },
  amber: { color: colors.warning, fontSize: typeSize.hint },
  green: { color: colors.accent, fontSize: typeSize.hint, fontWeight: typeWeight.bold },
  dates: { gap: 5, padding: 8, backgroundColor: colors.surfaceMuted, borderRadius: 14 },
  dateHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateTitle: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  dateArrow: { minWidth: 38, minHeight: 40, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  week: { flexDirection: 'row', gap: 3 },
  day: { flex: 1, alignItems: 'center', paddingVertical: 7, borderRadius: 9, gap: 3 },
  dayLabel: { color: colors.inkSubtle, fontSize: typeSize.tiny },
  dayNumber: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { paddingHorizontal: 9, justifyContent: 'center', borderRadius: 9, backgroundColor: colors.surfaceMuted },
});
