import { privateRideRequest } from '@/features/planning/private-ride-params';
import { currentMinute, minute, type TripTime } from '@/api/trip-time';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { router, useFocusEffect, useLocalSearchParams } from 'expo-router';
import { ActivityIndicator, Platform, StatusBar, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { TripTimePicker } from './trip-time-picker';
import { RouteHeader } from './route-header';
import { PlanningScreen } from './planning-screen';
import { placesClient } from '@/api/places-client';
import { retainPin } from '@/api/map-pins';
import { readFix, rememberFix } from './planning-location-handoff';
import { RouteOption } from './route-option';
import { atlas, colors, spacing, typography } from '@/theme';
import { runWhileForeground } from '@/api/foreground-work';
import { listPreviewRoutes } from '@/api/planning';
import { AtlasAction, AtlasHeading, atlasCopy as t } from '@/components/fold-atlas';
import { Screen } from '@/components/screen';

type Preview = Awaited<ReturnType<typeof listPreviewRoutes>>;
export function ResultsScreen() {
  const params = useLocalSearchParams();
  const scalar = (key: string) => typeof params[key] === 'string' ? params[key] : undefined;
  const ambiguous = ['destinationId', 'originId', 'fixKey', 'origin', 'pickup', 'dropoff'].some(key => Array.isArray(params[key]));
  const destinationId = ambiguous ? undefined : scalar('destinationId')?.trim();
  const origin = scalar('origin'), originId = scalar('originId'), fixKey = scalar('fixKey');
  const pickup = scalar('pickup'), dropoff = scalar('dropoff');
  const locationInputs = useMemo(() => ({
    originCoordinates: originId === 'current-location' ? readFix(fixKey) : placesClient.getMapPlace(originId)?.coordinates,
    destinationCoordinates: destinationId === 'current-location' ? readFix(fixKey) : placesClient.getMapPlace(destinationId)?.coordinates,
  }), [originId, destinationId, fixKey]);
  useEffect(() => {
    const a = retainPin(originId), b = retainPin(destinationId);
    return () => { a(); b(); };
  }, [originId, destinationId]);
  const [completedSearch, setCompletedSearch] = useState<string>();
  const [editing, setEditing] = useState<'origin' | 'destination'>();
  const [timeOpen, setTimeOpen] = useState(false);
  const closeTime = useCallback(() => setTimeOpen(false), []);
  const [schedule, setSchedule] = useState<TripTime | undefined>(() => {
    const mode=scalar('timeMode'),at=Number(scalar('timeAt'));
    return (mode==='depart'||mode==='arrive') && Number.isSafeInteger(at) && at>0 && at<=8.64e15 ? {mode,at} : undefined;
  });
  const searchKey = JSON.stringify([destinationId, originId, origin, pickup, dropoff, schedule?.mode, schedule?.at]);
  const openingItinerary = useRef(false);
  const [lastOpenedQuote, setLastOpenedQuote] = useState<string>();
  // One push per tap sequence. The navigator restores this exact comparison on pop.
  useFocusEffect(useCallback(() => { openingItinerary.current = false; }, []));
  const [now, setNow] = useState(currentMinute);
  const compare = !editing && !timeOpen;
  const [preview, setPreview] = useState<Preview>();
  const [retryAttempt, setRetryAttempt] = useState(0);
  const [failed, setFailed] = useState(false);
  const retryAt = useRef<{ search: string; at: number } | undefined>(undefined);
  const [pending, setPending] = useState(true);
  const searching = pending || completedSearch !== searchKey;
  const mode = schedule?.mode ?? 'depart';
  const fixedAt = schedule?.at;
  const lastQuote = useRef<{ key: string; promise: Promise<Preview> } | undefined>(undefined);
  // Start on first focus, without a visibility-state render/effect round trip.
  useFocusEffect(useCallback(() => {
    if (!compare || !destinationId) return;
    const requestedDestination = destinationId;
    return runWhileForeground(() => {
      let active = true;
      let timer: ReturnType<typeof setTimeout>;
      let observed: Promise<Preview> | undefined;
      function update() {
        const time = currentMinute();
        setNow(time);
        const at = retryAt.current?.search === searchKey ? retryAt.current.at : fixedAt ?? time;
        retryAt.current = undefined;
        const key = JSON.stringify([searchKey, locationInputs, mode, at]);
        if (lastQuote.current?.key !== key) {
          setPending(true); setFailed(false);
          lastQuote.current = { key, promise: listPreviewRoutes(requestedDestination, {
            originId, origin, ...locationInputs, schedule: { mode, at },
            ...privateRideRequest(pickup, dropoff),
          }) };
        }
        const quote = lastQuote.current.promise;
        if (quote !== observed) {
          observed = quote;
          void quote.then(
            value => { if (active && observed === quote) { setPreview(value); setCompletedSearch(searchKey); setPending(false); } },
            () => { if (active && observed === quote) { lastQuote.current = undefined; retryAt.current = { search: searchKey, at }; setFailed(true); setPreview(undefined); setCompletedSearch(searchKey); setPending(false); } },
          );
        }
        if (fixedAt === undefined || mode === 'arrive') timer = setTimeout(update, minute - Date.now() % minute);
      }
      update();
      return () => { active = false; clearTimeout(timer); };
    });
  }, [compare, destinationId, originId, origin, locationInputs, pickup, dropoff, mode, fixedAt, searchKey, retryAttempt]));

  const trip = destinationId ? preview?.trip : undefined;
  const options = useMemo(() => (preview?.routes ?? []).filter(route =>
    schedule?.mode !== 'arrive' || route.departure >= now), [preview, schedule, now]);
  const first = options[0];
  const baseline = options.find((route) => route.recommended)?.minutes;

  const cards = useMemo(() => options.map(route => (
    <RouteOption key={route.id} route={route} baseline={baseline} arriveBy={schedule?.mode === 'arrive'} selected={route.id === lastOpenedQuote}
      onSelect={() => {
        if (searching || !trip || openingItinerary.current) return;
        openingItinerary.current = true;
        setLastOpenedQuote(route.id);
        // Opaque API quote identifies the exact itinerary, including time and private legs.
        // No coordinates, addresses or serialized route objects go in the URL.
        router.push({ pathname: '/plan/details', params: { destinationId: trip.destination.id, routeId: route.id } });
      }} />
  )), [options, baseline, schedule, searching, trip, lastOpenedQuote]);

  const covered = timeOpen || Boolean(editing);
  return (
    <View style={styles.results}>
      <View style={styles.results} pointerEvents={covered ? 'none' : 'auto'}
        {...(Platform.OS === 'web' && covered ? { inert: true } : undefined)}
        accessibilityElementsHidden={covered} importantForAccessibility={covered ? 'no-hide-descendants' : 'auto'}>
        <Screen showBack={!trip} title={trip ? undefined : t('Choose a route','בחירת מסלול')} backFallback="/plan" contentStyle={styles.content}>
          <StatusBar barStyle="dark-content" />
          {!destinationId ? <Text style={styles.muted}>{t('Choose a destination to find routes.','בחרו יעד כדי לחפש מסלולים.')}</Text> : !trip ? (pending
            ? <ActivityIndicator accessibilityLabel={t('Finding routes','בחיפוש מסלולים')} color={colors.ink} />
            : failed ? <View><Text accessibilityRole="alert" style={styles.muted}>{t('Couldn’t load routes.','לא ניתן לטעון את המסלולים.')}</Text>
              <AtlasAction secondary label={t('Retry','ניסיון נוסף')} onPress={() => setRetryAttempt(n => n + 1)}/></View>
            : <Text style={styles.muted}>{t('No preview routes are available. Choose another destination.','אין מסלולים זמינים לתצוגה. בחרו יעד אחר.')}</Text>
          ) : <>
            <RouteHeader origin={originId==='current-location' ? t(trip.origin,'המיקום הנוכחי') : trip.origin} destination={trip.destination.id==='current-location' ? t(trip.destination.name,'המיקום הנוכחי') : trip.destination.name} schedule={schedule}
              expanded={timeOpen} openTime={() => setTimeOpen(true)} edit={setEditing}
              swap={() => router.setParams({
                originId: trip.destination.id, origin: trip.destination.id.startsWith('pin-') ? '' : trip.destination.name,
                destinationId: originId ?? 'current-location',
              })} />
            <AtlasHeading eyebrow={t('Field notes / Compare','אטלס / השוואת מסלולים')}
              title={t(`Ways to ${trip.destination.name}`, `מסלולים אל ${trip.destination.name}`)}
              detail={t('Sample routes · Simulated times','מסלולים לדוגמה · זמנים בהדמיה')} />
            {completedSearch !== searchKey && <ActivityIndicator accessibilityLabel={t('Finding routes','בחיפוש מסלולים')} color={colors.ink} />}
            {completedSearch === searchKey && !first && (
              <Text accessibilityRole="alert" style={styles.muted}>{[trip.destination.id, trip.originPlace?.id].some(id => id?.startsWith('pin-')) ? t('No sample routes cover this address. Try another address or stop.','אין מסלולים לדוגמה לכתובת זו. נסו כתובת אחרת או תחנה אחרת.') : t('No routes can arrive by this time. Choose a later arrival.','אין מסלולים שמגיעים עד שעה זו. בחרו שעת הגעה מאוחרת יותר.')}</Text>
            )}
            {completedSearch === searchKey && (
              <View key={completedSearch} style={styles.cards}>
                {cards}
              </View>
            )}
          </>}
        </Screen>
      </View>
      {editing && <View style={[StyleSheet.absoluteFill, styles.editor]} accessibilityViewIsModal>
        <PlanningScreen picker={{
          field: editing,
          selectedId: editing === 'origin' ? originId : destinationId,
          otherEndpoint: editing === 'origin'
            ? {id: destinationId!, coordinates: locationInputs.destinationCoordinates}
            : {id: originId ?? 'current-location', coordinates: locationInputs.originCoordinates},
          onBack: () => setEditing(undefined),
          onChoose: place => {
            const endpointParams = editing === 'origin'
              ? { originId: place.id, origin: place.id.startsWith('pin-') ? '' : place.name }
              : { destinationId: place.id };
            // Never serialize a device fix/address. Only the in-memory opaque key follows the picker.
            router.setParams(place.id === 'current-location'
              ? { ...endpointParams, fixKey: place.coordinates ? rememberFix(place.coordinates) : '' }
              : endpointParams);
            setEditing(undefined);
          },
        }} />
      </View>}
      {timeOpen && <TripTimePicker schedule={schedule} close={closeTime} onChange={setSchedule} />}
    </View>
  );
}

const styles = StyleSheet.create({
  results: { flex: 1 },
  editor: { backgroundColor: colors.bgNeutral },
  cards: { backgroundColor:atlas.paper, borderBottomWidth:1, borderBottomColor:atlas.rule },
  content: { backgroundColor:atlas.paper, paddingHorizontal:atlas.gutter, gap:spacing.md },
  muted: typography.description,
});
