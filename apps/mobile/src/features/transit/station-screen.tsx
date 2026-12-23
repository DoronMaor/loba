import { backChevron, forwardChevron } from '@/theme/interface-locale';
import { AtlasAction, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/fold-atlas';
import { ServiceBadge } from '@/components/service-badge';
import { useFavorite } from '@/features/profile/use-rider-profile';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionOption } from '@/components/selection-option';
import { atlas, colors } from '@/theme';
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { BackButton } from '@/components/back-button';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import {useQuery} from '@tanstack/react-query';
import { stationCatalog, getTransitServiceDay, stationTimetable, transitApi } from '@/api/transit';
import { StationSign } from '@/components/station-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { TransitMapScreen, TransitTabs } from './transit-map-screen';
import { Timetable } from './departure-timetable';
import { modeName } from '@/theme/transport-copy';

const weekday = new Intl.DateTimeFormat(t('en','he'), { weekday: 'short', timeZone: 'UTC' });
const fullDate = new Intl.DateTimeFormat(t('en','he'), { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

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
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Previous date','התאריך הקודם')} disabled={value === 0} onPress={() => onSelect(value - 1)} style={[styles.dateArrow, value === 0 && styles.disabled]}><Text style={styles.arrow}>{backChevron()}</Text></FeedbackPressable>
        <Text accessibilityLiveRegion="polite" style={styles.dateTitle}>{fullDate.format(dateAt(today, value))}</Text>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Next date','התאריך הבא')} onPress={() => onSelect(value + 1)} style={styles.dateArrow}><Text style={styles.arrow}>{forwardChevron()}</Text></FeedbackPressable>
      </View>
      <View style={styles.week}>
        {Array.from({ length: 7 }, (_, index) => {
          const offset = start + index;
          const date = dateAt(today, offset);
          return (
            <SelectionOption key={offset} accessibilityLabel={fullDate.format(date)} selected={value === offset} onPress={() => onSelect(offset)} style={styles.day}>
              {(color) => <>
                <Text style={[styles.dayLabel, { color }]}>{offset === 0 ? t('Today','היום') : weekday.format(date)}</Text>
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
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / Math.max(1, fontScale) < 320;
  const [showAll, setShowAll] = useState(false);
  const [opposite, setOpposite] = useState(direction === '1');
  const [saved, toggleFavorite] = useFavorite('station', id);
  const query=useQuery({queryKey:['transit','station-board',id,opposite],staleTime:30_000,
    queryFn:async()=>{await stationCatalog.load();return transitApi.getStation(id,opposite) ?? null;}});
  const station=query.data ?? undefined;
  const today = getTransitServiceDay();
  const serviceDay = dateAt(today, dayOffset).toISOString().slice(0, 10);
  const timetable = useMemo(() => tab === 'Timetable' ? stationTimetable(station, today, serviceDay, line) : [],
    [station, today, serviceDay, line, tab]);

  if (!station) return <View style={[styles.screen, { padding: 18, paddingTop: top + 12 }]}><BackButton floating={false} fallbackHref="/search" /><Text style={styles.title}>{query.isPending ? t('Loading station…','התחנה בטעינה…') : query.isError ? t('Station unavailable','התחנה לא זמינה') : t('Stop not found','התחנה לא נמצאה')}</Text>{query.isError && <FeedbackPressable accessibilityRole="button" style={{minHeight:44,justifyContent:'center'}} onPress={() => void query.refetch()}><Text>{t('Retry','ניסיון חוזר')}</Text></FeedbackPressable>}</View>;

  return (
    <TransitMapScreen center={station.coordinates} kind="stop" favorite={saved} onFavorite={toggleFavorite} map={
        <View pointerEvents="none" style={styles.mapFocus} accessible accessibilityLabel={t('Map centered on ','מרכז המפה: ') + station.name}>
          {station.boardingStopNumber && <View style={styles.halo}><View style={styles.stopMarker}><StationSign mode={station.mode} size={34} /></View></View>}
        </View>
      }>
          <View style={styles.headingRow}><Text variant="atlasKicker">{t('Station board','לוח התחנה')}</Text>{station.boardingStopNumber && <Text style={styles.muted}>#{station.boardingStopNumber}</Text>}</View>
          <AtlasHeading title={station.name} detail={station.destinations.filter(item => item.lines.some(id => station.lineIds.includes(id))).map(item => item.name).join(' · ')} />
          <View style={styles.headingRow}>
            <Text style={styles.muted}>{modeName(station.mode)} · {station.lineIds.join(' · ')}</Text>
            <FeedbackPressable accessibilityRole="button" onPress={() => { setShowAll(false); setOpposite(!opposite); }} style={styles.direction}>
              <Text style={styles.numberText}>{opposite ? t('Original direction','הכיוון המקורי') : t('Other direction','הכיוון הנגדי')} ⇄</Text>
            </FeedbackPressable>
          </View>
          {!station.boardingStopNumber && <Text style={styles.muted}>{t('Boarding point unknown. The map shows the station area.','נקודת העלייה אינה ידועה. המפה מציגה את אזור התחנה.')}</Text>}
          <AtlasNote>{t('Sample station · Simulated times','תחנה לדוגמה · הזמנים בהדמיה')}</AtlasNote>
          <TransitTabs labels={['Arrivals', 'Timetable']} value={tab} select={setTab} />

          {tab === 'Arrivals' ? <View style={styles.section}>
            {(showAll ? station.arrivals : station.arrivals.slice(0,12)).map((arrival) => (
              <FeedbackPressable key={arrival.line + ':' + arrival.name + ':' + arrival.minutes} accessibilityRole="button" accessibilityLabel={modeName(station.mode) + ' ' + arrival.line + ' ' + arrival.name + ' ' + arrival.via + t(', in ',', בעוד ') + arrival.minutes + t(' minutes. Following departure in ',' דקות. היציאה הבאה בעוד ') + arrival.next + t(' minutes. Simulated times.',' דקות. הזמנים בהדמיה.')} onPress={() => router.push({ pathname: '/lines/[id]', params: { id: arrival.line, ...(opposite && { direction: 'reverse' }) } })} style={styles.arrival}>
                <View style={[styles.headingRow,narrow && styles.stack]}>
                  <ServiceBadge mode={station.mode} line={arrival.line} />
                  <View style={styles.arrivalDestination}><Text style={styles.arrivalTitle}>{arrival.name}</Text><Text style={styles.muted}>{arrival.via}</Text></View>
                  <Text style={styles.minutes}>{arrival.minutes}{t('m',' דק׳')}</Text>
                </View>
                <View style={styles.headingRow}>
                  <Text style={styles.muted}>{t('Following departure','היציאה הבאה')} · {arrival.next} {t('min','דק׳')}</Text>
                </View>
              </FeedbackPressable>
            ))}
            {station.arrivals.length > 12 && <AtlasAction secondary label={showAll ? t('Show fewer lines','הצגת פחות קווים') : t('Show all lines','הצגת כל הקווים')} onPress={() => setShowAll(!showAll)} />}
            {!station.arrivals.length && <Text style={styles.muted}>{t('No upcoming arrivals.','אין הגעות קרובות.')}</Text>}
          </View> : <View style={styles.section}>
            <StationDates today={today} value={dayOffset} onSelect={setDayOffset} />
            <View style={styles.filters}>
              {[undefined, ...station.lineIds].map((item) => (
                <SelectionOption key={item ?? 'all'} selected={item === line} onPress={() => setLine(item)} style={styles.filter}>
                  {(color) => <Text style={[styles.tabText, { color }]}>{item ?? t('All lines','כל הקווים')}</Text>}
                </SelectionOption>
              ))}
            </View>
            {timetable.length ? <Timetable rows={timetable} /> : <Text style={styles.muted}>{opposite ? t('Timetable unavailable for this direction.','אין מידע על לוח הזמנים בכיוון זה.') : t('No scheduled departures for this date and line.','אין יציאות מתוכננות בתאריך ובקו שנבחרו.')}</Text>}
          </View>}
    </TransitMapScreen>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  arrow: { color: colors.ink, fontSize: typeSize.display, fontWeight: typeWeight.medium },
  mapFocus: { height: 160, alignItems: 'center', justifyContent: 'center' },
  halo: { width: 80, height: 80, borderRadius: 40, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.halo },
  stopMarker: { width: 49, height: 49, borderRadius: 25, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surface, boxShadow: `0px 4px 16px ${colors.shadow}` },
  headingRow: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  title: { flexShrink: 1, color: colors.ink, fontSize: typeSize.displaySmall, fontWeight: typeWeight.extrabold },
  numberText: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.hint },
  direction: { minHeight: 44, justifyContent: 'center' },
  muted: { fontSize: typeSize.hint, color: atlas.muted, flexShrink: 1 },
  tabText: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  section: { gap: atlas.rowGap },
  stack: { flexDirection:'column',alignItems:'flex-start' },
  arrival: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule, paddingVertical: 12, gap: 6 },
  arrivalDestination: { flex: 1, gap: 3 },
  arrivalTitle: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  minutes: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.sectionTitle },
  dates: { gap: 5, padding: 8, backgroundColor: colors.surfaceMuted, borderRadius: 14 },
  dateHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  dateTitle: { flexShrink: 1, textAlign: 'center', color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  dateArrow: { minWidth: 44, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  disabled: { opacity: 0.35 },
  week: { flexWrap: 'wrap', flexDirection: 'row', gap: 3 },
  day: { flexGrow: 1, minWidth: 44, minHeight: 44, alignItems: 'center', paddingVertical: 7, borderRadius: 9, gap: 3 },
  dayLabel: { color: colors.inkSubtle, fontSize: typeSize.tiny },
  dayNumber: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  filter: { paddingHorizontal: 9, justifyContent: 'center', borderRadius: 9, backgroundColor: colors.surfaceMuted },
});
