import { useScheduledDepartures } from '../hooks/use-scheduled-departures';
import { backendClient } from '@/services/api/backend-client';
import { forwardChevron } from '@/i18n/interface-locale';
import { AtlasAction, AtlasHeading, AtlasNote, atlasCopy as t } from '@/components/ui/fold-atlas';
import { GhostList, GhostMapDetail } from '@/components/ui/ghost-loader';
import { playHaptic } from '@/components/ui/selection-feedback';
import { Screen } from '@/components/ui/screen';
import { Icon } from '@/components/icons/icon';
import { ServiceBadge } from '@/components/transit/service-badge';
import { useFavorite } from '@/features/profile/hooks/use-rider-profile';
import { typeSize, typeWeight } from '@/theme/typography';
import { runWhileForeground } from '@/lib/lifecycle/foreground-work';
import { themedStyles, useTheme } from '@/theme/index';
import { useCallback, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import {useQuery, useQueryClient} from '@tanstack/react-query';
import { mapBackendMode } from '@/services/transit/transport-mode';
import { mapBackendStop, stationCatalog, transitApi } from '@/services/transit/transit';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { StationMapScreen } from './transit-map-screen';
import { modeName } from '@/i18n/transport-copy';
import { useTransitDetail, type StationDetailParams } from '../hooks/transit-detail-context';

const clock = new Intl.DateTimeFormat('en-GB', {
  timeZone: 'Asia/Jerusalem', hour: '2-digit', minute: '2-digit', hourCycle: 'h23',
});

function useBoardClock(active: boolean) {
  const [now, setNow] = useState(Date.now);
  useFocusEffect(useCallback(() => {
    if (!active) return;
    return runWhileForeground(() => {
      let timer: ReturnType<typeof setTimeout>;
      function tick() {
        const time = Date.now();
        setNow(time);
        timer = setTimeout(tick, 60_000 - time % 60_000);
      }
      tick();
      return () => clearTimeout(timer);
    });
  }, [active]));
  return now;
}

export function StationScreen({detailParams}: {detailParams?: StationDetailParams} = {}) {
  const { colors } = useTheme();
  const styles = useStyles();
  const routeParams = useLocalSearchParams<StationDetailParams>();
  const { id, opposite: direction } = detailParams ?? routeParams;
  const detail = useTransitDetail();
  const active = detail?.active ?? true;
  const openLine = (params: Parameters<NonNullable<typeof detail>['openLine']>[0]) => {
    if (detail) detail.openLine(params);
    else router.push({pathname: '/lines/[id]', params});
  };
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
  const board = useScheduledDepartures(station?.gtfs ? station.id : undefined, undefined, active);
  const now = useBoardClock(active && !!station?.gtfs);
  const serverRows = !board.isError && board.data?.status === 'available'
    ? board.data.departures.filter(row => Date.parse(row.departureAt) >= now)
    : [];

  if (query.isPending) {
    return (
      <Screen backFallback="/search" onBackPress={detail?.back} showBack>
        <GhostMapDetail accessibilityLabel={t('Loading station…', 'התחנה בטעינה…')} />
      </Screen>
    );
  }

  if (!station) {
    const title = query.isError
      ? t('Station unavailable', 'התחנה לא זמינה')
      : t('Stop not found', 'התחנה לא נמצאה');
    return (
      <Screen backFallback="/search" onBackPress={detail?.back}>
        <AtlasHeading title={title} />
        {query.isError && (
          <AtlasAction secondary label={t('Retry', 'ניסיון חוזר')} onPress={() => { void query.refetch(); }} />
        )}
      </Screen>
    );
  }

  return (
    <StationMapScreen station={{ id: station.id, name: station.name, coordinates: station.coordinates, stationMode: station.mode }}
      favorite={saved} onFavorite={toggleFavorite} onBack={detail?.back}
      heading={<>
        <View style={[styles.mode, {backgroundColor: colors.transit[station.mode]}]}>
          <Icon name={station.mode} size={22} color={colors.white} />
        </View>
        <View style={styles.arrivalDestination}>
          <View style={styles.headingRow}>
            <Text variant="atlasKicker">{modeName(station.mode)}</Text>
            {!!station.boardingStopNumber && <Text style={styles.muted}>#{station.boardingStopNumber}</Text>}
          </View>
          <Text accessibilityRole="header" variant="atlasSubhead" numberOfLines={2}>{station.name}</Text>
        </View>
        {!station.gtfs && <FeedbackPressable accessibilityRole="button"
          accessibilityLabel={opposite ? t('Original direction','הכיוון המקורי') : t('Other direction','הכיוון הנגדי')}
          onPress={() => { playHaptic('selection'); setShowAll(false); setOpposite(!opposite); }} style={styles.direction}>
          <Icon name="swap" size={20} />
        </FeedbackPressable>}
      </>}>
      {!station.boardingStopNumber && <Text style={styles.muted}>{t('Boarding point unknown. The map shows the station area.','נקודת העלייה אינה ידועה. המפה מציגה את אזור התחנה.')}</Text>}
      {!station.gtfs && station.lineIds.length > 0 && <AtlasNote>{t('Simulated times','הזמנים בהדמיה')}</AtlasNote>}
      {station.gtfs ? <View>
        <View style={styles.headingRow}>
          <Text variant="atlasKicker">{t('Upcoming departures','היציאות הקרובות')}</Text>
        </View>
        {board.isPending ? (
          <GhostList count={4} leading trailing accessibilityLabel={t('Loading departures…','היציאות בטעינה…')} />
        ) : serverRows.length > 0 ? (showAll ? serverRows : serverRows.slice(0, 12)).map(row => {
          const time = Date.parse(row.departureAt);
          const minutes = Math.ceil((time - now) / 60_000);
          const remaining = minutes ? minutes + t(' min',' דק׳') : t('Now','עכשיו');
          const scheduled = clock.format(time);
          const mode = mapBackendMode(row.mode);
          return (
            <FeedbackPressable key={row.tripId + ':' + row.stopSequence + ':' + row.departureAt}
              accessibilityRole="button" accessibilityHint={t('Open line details','פתיחת פרטי הקו')}
              accessibilityLabel={[modeName(mode), row.line, row.destination, remaining, t('Scheduled','לפי לוח הזמנים'), scheduled].join(', ')}
              style={[styles.arrival, styles.headingRow, narrow && styles.stack]}
              onPress={() => {
                playHaptic('selection');
                openLine({
                  id: row.routeId, source: 'gtfs', stationId: row.stopId, stationSequence: String(row.stopSequence), ...(row.directionId === 1 && {direction: 'reverse'}),
                });
              }}>
              <ServiceBadge mode={mode} line={row.line} />
              <View style={styles.arrivalDestination}>
                <Text style={styles.arrivalTitle}>{row.destination}</Text>
                <Text style={styles.muted}>{t('Scheduled','לפי לוח הזמנים')} · {scheduled}</Text>
              </View>
              <Text style={styles.minutes}>{remaining}</Text>
              <Text style={styles.chevron}>{forwardChevron()}</Text>
            </FeedbackPressable>
          );
        }) : <Text style={styles.muted}>{board.isError || board.data?.status !== 'available'
            ? t('Scheduled departures unavailable.','היציאות המתוכננות אינן זמינות.')
            : t('No scheduled departures.','אין יציאות מתוכננות.')}</Text>}
        {serverRows.length > 12 && <AtlasAction secondary label={showAll ? t('Show fewer departures','הצגת פחות יציאות') : t('Show all departures','הצגת כל היציאות')} onPress={() => setShowAll(!showAll)} />}
      </View> : <View>
        {(showAll ? station.arrivals : station.arrivals.slice(0,12)).map((arrival) => (
          <FeedbackPressable key={arrival.line + ':' + arrival.name + ':' + arrival.minutes} accessibilityRole="button" accessibilityLabel={modeName(station.mode) + ' ' + arrival.line + ' ' + arrival.name + ' ' + arrival.via + t(', in ',', בעוד ') + arrival.minutes + t(' minutes. Following departure in ',' דקות. היציאה הבאה בעוד ') + arrival.next + t(' minutes. Simulated times.',' דקות. הזמנים בהדמיה.')} onPress={() => openLine({id: arrival.line, stationId: station.id, ...(opposite && {direction: 'reverse'})})} style={styles.arrival}>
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
      </View>}
    </StationMapScreen>
  );
}

const useStyles = themedStyles(({ colors, atlas }) => StyleSheet.create({
  chevron: { color: colors.inkSubtle, fontSize: typeSize.sectionTitle },
  headingRow: { flexWrap: 'wrap', flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: 8 },
  mode: { width: 44, height: 44, borderRadius: 12, justifyContent: 'center', alignItems: 'center' },
  direction: { width: 44, height: 44, borderRadius: 22, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  muted: { fontSize: typeSize.hint, color: atlas.muted, flexShrink: 1 },
  stack: { flexDirection:'column',alignItems:'flex-start' },
  arrival: { borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule, paddingVertical: 12, gap: 6 },
  arrivalDestination: { flex: 1, gap: 3 },
  arrivalTitle: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  minutes: { color: colors.ink, fontWeight: typeWeight.extrabold, fontSize: typeSize.sectionTitle },
}));
