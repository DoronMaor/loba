import { useScheduledDepartures } from '../hooks/use-scheduled-departures';
import { backendClient } from '@/services/api/backend-client';
import { backChevron, forwardChevron } from '@/i18n/interface-locale';
import { AtlasAction, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/ui/fold-atlas';
import { GhostMapDetail } from '@/components/ui/ghost-loader';
import { playHaptic } from '@/components/ui/selection-feedback';
import { Screen } from '@/components/ui/screen';
import { ServiceBadge } from '@/components/transit/service-badge';
import { useFavorite } from '@/features/profile/hooks/use-rider-profile';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionGroup, SelectionOption } from '@/components/ui/selection-option';
import { atlas, colors } from '@/theme/index';
import { useMemo, useState } from 'react';
import { router, useLocalSearchParams } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import { mapBackendStop, stationCatalog, getTransitServiceDay, stationTimetable, transitApi } from '@/services/transit/transit';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { TransitMapScreen, TransitTabs } from './transit-map-screen';
import { Timetable } from '../components/departure-timetable';
import { modeName } from '@/i18n/transport-copy';

const weekday = () => new Intl.DateTimeFormat(t('en','he'), { weekday: 'short', timeZone: 'UTC' });
const fullDate = () => new Intl.DateTimeFormat(t('en','he'), { weekday: 'long', month: 'long', day: 'numeric', timeZone: 'UTC' });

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
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Previous date','התאריך הקודם')} disabled={value === 0} onPress={() => { playHaptic('selection'); onSelect(value - 1); }} style={[styles.dateArrow, value === 0 && styles.disabled]}><Text style={styles.arrow}>{backChevron()}</Text></FeedbackPressable>
        <Text accessibilityLiveRegion="polite" style={styles.dateTitle}>{fullDate().format(dateAt(today, value))}</Text>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Next date','התאריך הבא')} onPress={() => { playHaptic('selection'); onSelect(value + 1); }} style={styles.dateArrow}><Text style={styles.arrow}>{forwardChevron()}</Text></FeedbackPressable>
      </View>
      <SelectionGroup key={start} value={value} style={styles.week}>
        {Array.from({ length: 7 }, (_, index) => {
          const offset = start + index;
          const date = dateAt(today, offset);
          return (
            <SelectionOption key={offset} optionKey={offset} accessibilityLabel={fullDate().format(date)} selected={value === offset} onPress={() => { if (value !== offset) { playHaptic('selection'); onSelect(offset); } }} style={styles.day}>
              {(color) => <>
                <Text style={[styles.dayLabel, { color }]}>{offset === 0 ? t('Today','היום') : weekday().format(date)}</Text>
                <Text style={[styles.dayNumber, { color }]}>{date.getUTCDate()}</Text>
              </>}
            </SelectionOption>
          );
        })}
      </SelectionGroup>
    </View>
  );
}

export function StationScreen() {
  const { id, opposite: direction, timetable: timetableLine } = useLocalSearchParams<{ id: string; opposite?: string; timetable?: string }>();
  const [tab, setTab] = useState<'Arrivals' | 'Timetable'>(timetableLine ? 'Timetable' : 'Arrivals');
  const [line, setLine] = useState<string | undefined>(timetableLine);
  const [dayOffset, setDayOffset] = useState(0);
  const { width, fontScale } = useWindowDimensions();
  const narrow = width / Math.max(1, fontScale) < 320;
  const [showAll, setShowAll] = useState(false);
  const [opposite, setOpposite] = useState(direction === '1');
  const [saved, toggleFavorite] = useFavorite('station', id);
  const queryClient = useQueryClient();
  const query=useQuery({queryKey:['transit','station-board',id,opposite],
    queryFn: async () => {
      let stop = queryClient.getQueryData<Parameters<typeof transitApi.getStation>[2]>(['transit', 'gtfs-stop', id]);
      const testFixture = process.env.NODE_ENV === 'test' && !process.env.EXPO_PUBLIC_LOBA_API_URL;
      if (!stop && !testFixture) {
        const remote = await backendClient.fetchStop(id);
        if (remote) {
          stop = mapBackendStop(remote);
          queryClient.setQueryData(['transit', 'gtfs-stop', id], stop);
        }
      }
      if (!stop && !testFixture) return null;
      if (!stop) await stationCatalog.load();
      return transitApi.getStation(id, opposite, stop) ?? null;
    }});
  const station=query.data ?? undefined;
  const today = getTransitServiceDay();
  const serviceDay = dateAt(today, dayOffset).toISOString().slice(0, 10);
  const board = useScheduledDepartures(
    station?.gtfs ? station.id : undefined,
    tab === 'Timetable' ? serviceDay : undefined,
    true,
    tab === 'Timetable' ? timetableLine : undefined,
  );
  const serverRows = board.data?.status === 'available' ? board.data.departures.filter(row => tab !== 'Timetable' || !timetableLine || row.routeId === timetableLine || row.line === timetableLine) : [];
  const clock = new Intl.DateTimeFormat(t('en','he'), {timeZone:'Asia/Jerusalem', hour:'2-digit', minute:'2-digit', hourCycle:'h23'});
  const timetable = useMemo(() => tab === 'Timetable' ? stationTimetable(station, today, serviceDay, line) : [],
    [station, today, serviceDay, line, tab]);

  if (query.isPending) {
    return (
      <Screen backFallback="/search" showBack>
        <GhostMapDetail accessibilityLabel={t('Loading station…', 'התחנה בטעינה…')} />
      </Screen>
    );
  }

  if (!station) {
    const title = query.isError
      ? t('Station unavailable', 'התחנה לא זמינה')
      : t('Stop not found', 'התחנה לא נמצאה');
    return (
      <Screen backFallback="/search">
        <AtlasHeading title={title} />
        {query.isError && (
          <AtlasAction secondary label={t('Retry', 'ניסיון חוזר')} onPress={() => { void query.refetch(); }} />
        )}
      </Screen>
    );
  }

  return (
    <TransitMapScreen station={{ id: station.id, name: station.name, coordinates: station.coordinates, stationMode: station.mode }}
      kind="stop" favorite={saved} onFavorite={toggleFavorite}>
          <View style={styles.headingRow}><Text variant="atlasKicker">{t('Station board','לוח התחנה')}</Text>{station.boardingStopNumber && <Text style={styles.muted}>#{station.boardingStopNumber}</Text>}</View>
          <AtlasHeading title={station.name} detail={station.destinations.filter(item => item.lines.some(id => station.lineIds.includes(id))).map(item => item.name).join(' · ')} />
          <View style={styles.headingRow}>
            <Text style={styles.muted}>{modeName(station.mode)} · {station.lineIds.join(' · ')}</Text>
            {!station.gtfs && <FeedbackPressable accessibilityRole="button" onPress={() => { playHaptic('selection'); setShowAll(false); setOpposite(!opposite); }} style={styles.direction}>
              <Text style={styles.numberText}>{opposite ? t('Original direction','הכיוון המקורי') : t('Other direction','הכיוון הנגדי')} ⇄</Text>
            </FeedbackPressable>}
          </View>
          {!station.boardingStopNumber && <Text style={styles.muted}>{t('Boarding point unknown. The map shows the station area.','נקודת העלייה אינה ידועה. המפה מציגה את אזור התחנה.')}</Text>}
          {!station.gtfs && station.lineIds.length > 0 && <AtlasNote>{t('Simulated times','הזמנים בהדמיה')}</AtlasNote>}
          <TransitTabs labels={['Arrivals', 'Timetable']} value={tab} select={setTab} />

          {station.gtfs ? <View style={styles.section}>
            <AtlasNote>{t('Scheduled departures','יציאות מתוכננות')}</AtlasNote>
            {tab === 'Timetable' && <StationDates today={today} value={dayOffset} onSelect={setDayOffset} />}
            {serverRows.length > 0 ? <Timetable source="scheduled" rows={(showAll ? serverRows : serverRows.slice(0,12)).map(row => ({
              line: [row.line,row.destination].filter(Boolean).join(' · '),
              time: clock.format(new Date(row.departureAt)),
              expected: '',
              status: 'Scheduled',
            }))} /> : <Text style={styles.muted}>{board.isPending
              ? t('Loading departures…','טוען יציאות…')
              : board.isError || board.data?.status === 'unavailable'
                ? t('Scheduled departures unavailable.','היציאות המתוכננות אינן זמינות.')
                : t('No scheduled departures.','אין יציאות מתוכננות.')}</Text>}
            {serverRows.length > 12 && <AtlasAction secondary label={showAll ? t('Show fewer departures','הצגת פחות יציאות') : t('Show all departures','הצגת כל היציאות')} onPress={() => setShowAll(!showAll)} />}
          </View> : tab === 'Arrivals' ? <View style={styles.section}>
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
            <SelectionGroup value={line ?? 'all'} style={styles.filters}>
              {[undefined, ...station.lineIds].map((item) => (
                <SelectionOption key={item ?? 'all'} optionKey={item ?? 'all'} selected={item === line} onPress={() => { if (item !== line) { playHaptic('selection'); setLine(item); } }} style={styles.filter}>
                  {(color) => <Text style={[styles.tabText, { color }]}>{item ?? t('All lines','כל הקווים')}</Text>}
                </SelectionOption>
              ))}
            </SelectionGroup>
            {timetable.length ? <Timetable rows={timetable} /> : <Text style={styles.muted}>{opposite ? t('Timetable unavailable for this direction.','אין מידע על לוח הזמנים בכיוון זה.') : t('No scheduled departures for this date and line.','אין יציאות מתוכננות בתאריך ובקו שנבחרו.')}</Text>}
          </View>}
    </TransitMapScreen>
  );
}

const styles = StyleSheet.create({
  arrow: { color: colors.ink, fontSize: typeSize.display, fontWeight: typeWeight.medium },
  headingRow: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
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
