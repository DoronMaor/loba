import { CloseButton } from '@/components/ui/close-button';
import * as gps from 'expo-location';
import { useSearchLocation } from '../../home/hooks/search-location';
import { OpenFreeMap } from '../../home/components/open-free-map';
import { israelCenter } from '../../home/lib/initial-camera';
import { makePin, restorePin, retainPin, validPoint, type Point } from '@/lib/geo/map-pins';
import { useInputTypeface } from '@/components/ui/app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { type SavedPlaces, type SavedPlaceSlot } from '@/services/places/saved-place-store';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { radii, spacing, useTheme, themedStyles } from '@/theme/index';
import { AtlasHeading, atlasCopy as t } from '@/components/ui/fold-atlas';
import { TimeForm } from '../components/trip-time-picker';
import { fieldLabel, savedLabel, scheduleLabel } from '../lib/planning-labels';
import { type TripTime } from '@/lib/time/trip-time';
import { RouteMapPreview } from '../components/route-map-preview';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { BackButton } from '@/components/ui/back-button';
import { SheetInput } from '../lib/planning-sheet-controls';
import { savedPlacesQuery } from '@/services/places/saved-places-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { confirmSelection, playHaptic } from '@/components/ui/selection-feedback';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { AccessibilityInfo, BackHandler, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { GhostList } from '@/components/ui/ghost-loader';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { springConfig, useMorph } from '@/animations/use-morph';
import { useReducedMotion } from '@/animations/motion-preferences';

import { runWhileForeground } from '@/lib/lifecycle/foreground-work';
import { placesClient } from '@/services/places/places-client';
import { useDeviceLocation, useLocationStatus } from '../../home/hooks/use-device-location';
import { rememberFix } from '../lib/planning-location-handoff';
import { Icon } from '@/components/icons/icon';
import { BrandBadge } from '@/components/brand/wordmark';
import { PlanningButton, PlanningTop, PlanningViewport, SavedPlaceShortcuts } from '../components/planning-ui';

type Place = Awaited<ReturnType<typeof placesClient.searchPlaces>>[number];
type EndpointIdentity = Pick<Place, 'id' | 'coordinates'>;
function samePlace(a: EndpointIdentity, b?: EndpointIdentity) {
  return !!b && (a.id === b.id || (!!a.coordinates && !!b.coordinates && a.coordinates.every((n,i) => n === b.coordinates![i])));
}
type Endpoint = { manual?: Place; shortcut?: { slot: SavedPlaceSlot; place: Place } };
type Mode = 'form' | 'search' | 'map' | 'time';
type Filter = 'All' | 'Places' | 'Addresses' | 'Stations';

const locationMaxAgeMs = 30_000;
const locationMaxAccuracyM = 75;
const locationTimeoutMs = 10_000;

function withTimeout<T>(promise: Promise<T>, ms: number): Promise<T> {
  return new Promise((resolve, reject) => {
    const timer = setTimeout(() => reject(new Error('Location request timed out')), ms);
    promise.then(
      value => { clearTimeout(timer); resolve(value); },
      error => { clearTimeout(timer); reject(error); },
    );
  });
}

function usableFix(fix: gps.LocationObject | null | undefined): Point | undefined {
  if (!fix?.coords) return;
  const age = Date.now() - fix.timestamp;
  const fresh = !Number.isFinite(fix.timestamp) || (age >= 0 && age <= locationMaxAgeMs);
  const accurate = fix.coords.accuracy == null || (fix.coords.accuracy >= 0 && fix.coords.accuracy <= locationMaxAccuracyM);
  const point: Point = [fix.coords.longitude, fix.coords.latitude];
  return fresh && accurate && validPoint(point) ? point : undefined;
}

const filters: Filter[] = ['All', 'Places', 'Addresses', 'Stations'];


export function PlanningScreen({ picker, sheetVisible = true, inSheet = false, nativeSheet = false, onExpandedChange, onTimeHeightChange, backActionRef, onClose }: {
  picker?: { field: 'origin' | 'destination'; savedSlot?: SavedPlaceSlot; selectedId?: string; otherEndpoint?: EndpointIdentity; onChoose: (place: Place) => void; onBack: () => void };
  sheetVisible?: boolean; inSheet?: boolean; nativeSheet?: boolean; onExpandedChange?: (expanded: boolean) => void;
  onTimeHeightChange?: (height: number | undefined) => void; backActionRef?: Ref<() => boolean>; onClose?: () => void } = {}) {
  const { colors, atlas } = useTheme();
  const styles = useStyles();
  const { top, bottom } = useSafeAreaInsets();
  const [schedule,setSchedule] = useState<TripTime>();
  const [mode, setMode] = useState<Mode>(picker ? 'search' : 'form');
  const [setup, setSetup] = useState<{ slot: SavedPlaceSlot; fromForm: boolean }>();
  const setupSlot = picker?.savedSlot ?? setup?.slot;
  const [sessionOnly, setSessionOnly] = useState<Place>();
  const heading = useRef<React.ComponentRef<typeof View>>(null);
  const requestedHeadingFocus = useRef(false);
  const focusNewRideHeading = useCallback(() => {
    if (!sheetVisible || !nativeSheet || requestedHeadingFocus.current) return;
    requestedHeadingFocus.current = true;
    const target = heading.current;
    void AccessibilityInfo.isScreenReaderEnabled().then(enabled => {
      if (enabled && target && heading.current === target) AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
    }).catch(() => {});
  }, [nativeSheet, sheetVisible]);
  useEffect(focusNewRideHeading, [focusNewRideHeading]);
  const lastSubmitAt = useRef(0);
  const [openFailed, setOpenFailed] = useState(false);
  const saveToken = useRef(0);
  const [locating, setLocating] = useState(false);
  const [locationError, setLocationError] = useState(false);
  function cancelLocation() {
    if (locating) saveToken.current += 1;
    setLocating(false);
    setLocationError(false);
  }
  const lastSaveTap = useRef<{ slot: SavedPlaceSlot; id: string; at: number } | undefined>(undefined);
  useEffect(() => () => { saveToken.current += 1; }, []);
  const [saveFailed, setSaveFailed] = useState(false);
  const stepBack = useCallback(() => {
    if (mode === 'form') return false;
    setLocating(false);
    setLocationError(false);
    saveToken.current += 1;
    setSaveFailed(false);
    Keyboard.dismiss();
    if (mode === 'search' && setup) {
      setSetup(undefined);
      if (setup.fromForm) setMode('form');
      setQuery('');
      setFilter('All');
      return true;
    }
    if (picker && mode === 'search') {
      picker.onBack();
      return true;
    }
    setMode(mode === 'map' ? 'search' : 'form');
    return true;
  }, [mode, picker, setup]);
  useImperativeHandle(backActionRef, () => stepBack, [stepBack]);
  useFocusEffect(useCallback(() => {
    if (inSheet) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', stepBack);
    return () => subscription.remove();
  }, [inSheet, stepBack]));
  const [field, setField] = useState<'origin' | 'destination'>(picker?.field ?? 'destination');
  const { cameraHint, status: locationStatus } = useLocationStatus();
  const deviceFix = useDeviceLocation(true);
  const [currentLocation] = useState(placesClient.getCurrentLocation);
  const [endpoints, setEndpoints] = useState<Record<typeof field, Endpoint>>({
    origin: { manual: currentLocation }, destination: {},
  });
  const origin = endpoints.origin.shortcut?.place ?? endpoints.origin.manual ?? currentLocation;
  const destination = endpoints.destination.shortcut?.place ?? endpoints.destination.manual;
  useEffect(() => {
    const release = [endpoints.origin.manual, endpoints.destination.manual, origin, destination].map(p => retainPin(p?.id));
    return () => release.forEach(done => done());
  }, [endpoints, origin, destination]);
  // Current location has no static catalog coordinates; only the device can provide them.
  const resolveIdentity = (place: Place): Place => place.id === 'current-location' ? { ...place, coordinates: deviceFix } : place;
  const sameEndpoint = samePlace(resolveIdentity(origin), destination && resolveIdentity(destination));
  const [conflictingChoice, setConflictingChoice] = useState(false);
  const [query, setQuery] = useState('');
  const inputFace = useInputTypeface(query, styles.input);
  const client = useQueryClient();
  const { data: saved, isError: savedError, refetch: retrySaved } = useQuery(savedPlacesQuery);
  const [approximateStart, setApproximateStart] = useState(false);
  const [mapStart, setMapStart] = useState<Point>(israelCenter);
  const [mapPoint, setMapPoint] = useState<Point>();
  const [addressLookup, setAddressLookup] = useState<{point: Point; place?: Place}>();
  const [attempt, setAttempt] = useState(0);
  useEffect(() => {
    if (mode !== 'map' || !mapPoint) return;
    let active = true;
    let started = false;
    const release = runWhileForeground(() => {
      // A lookup already dispatched for this point survives a brief interruption.
      if (started) return () => {};
      const timer = setTimeout(() => {
        started = true;
        void placesClient.resolveMapPoint(mapPoint).then(place => { if (active) setAddressLookup({point:mapPoint,place}); },
          () => { if (active) setAddressLookup({point:mapPoint}); });
      }, 350);
      return () => clearTimeout(timer);
    });
    return () => { active = false; release(); };
  }, [mode, mapPoint, attempt]);
  const settled = addressLookup?.point === mapPoint ? addressLookup : undefined;
  const [filter, setFilter] = useState<Filter>('All');
  const reducedMotion = useReducedMotion();
  const swapTurns = useRef(0);
  const swapRotation = useSharedValue(0);
  const swapIconStyle = useAnimatedStyle(() => ({
    transform: [{ rotate: `${swapRotation.value}deg` }],
  }));
  const morph = useMorph();

  const usesCurrentLocation = picker
    ? picker.selectedId === currentLocation.id || picker.otherEndpoint?.id === currentLocation.id
    : origin.id === currentLocation.id || destination?.id === currentLocation.id;
  const near = useSearchLocation(usesCurrentLocation && sheetVisible && mode === 'search');
  const term = query.trim();
  const [settledTerm, setSettledTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettledTerm(term), 250);
    return () => clearTimeout(timer);
  }, [term]);
  const searchResults = useQuery({
    queryKey: ['planning-places', term, near?.key],
    queryFn: ({signal}) => placesClient.searchPlaces(term, near, signal),
    ...(near && {gcTime: 120_000, staleTime: 120_000, meta: {searchRevision: near.key}}),
    enabled: sheetVisible && mode === 'search' && (!term || term === settledTerm),
  });
  const places = searchResults.data ?? [];
  const loading = searchResults.isPending;
  const error = searchResults.isError;

  useLayoutEffect(() => {
    if (mode !== 'time') onTimeHeightChange?.(undefined);
    onExpandedChange?.(mode !== 'form' && mode !== 'time');
  }, [mode, onExpandedChange, onTimeHeightChange]);

  function search(nextField: typeof field) {
    saveToken.current += 1;
    setField(nextField);
    setSetup(undefined);
    setQuery('');
    setFilter('All');
    setMode('search');
  }

  function choose(place: Place, target = field, slot?: SavedPlaceSlot) {
    const resolved = resolveIdentity(place);
    if (picker && samePlace(resolved, picker.otherEndpoint)) {
      playHaptic('error');
      setConflictingChoice(true);
      Keyboard.dismiss();
      return;
    }
    confirmSelection();
    Keyboard.dismiss();
    if (picker) return picker.onChoose(resolved);
    setEndpoints(previous => {
      const endpoint = previous[target];
      // Shortcuts overlay (never overwrite) the rider's last manually chosen endpoint.
      const next: Endpoint = !slot ? { manual: place }
        : endpoint.shortcut?.slot === slot ? { manual: endpoint.manual }
        : { manual: endpoint.manual, shortcut: { slot, place } };
      return { ...previous, [target]: next };
    });
    setMode('form');
  }

  function swapEndpoints() {
    if (!destination) return;
    confirmSelection();
    if (reducedMotion === false) {
      swapTurns.current += 1;
      swapRotation.value = withSpring(swapTurns.current * 180, springConfig);
    } else {
      swapTurns.current = 0;
      swapRotation.value = 0;
    }
    const originName = origin.id === 'current-location' ? t(origin.name, 'המיקום הנוכחי') : origin.name;
    const destinationName = destination.id === 'current-location' ? t(destination.name, 'המיקום הנוכחי') : destination.name;
    setEndpoints(previous => ({
      origin: previous.destination,
      destination: previous.origin,
    }));
    AccessibilityInfo.announceForAccessibility(t(`Swapped. From ${destinationName}. To ${originName}.`, `המוצא והיעד הוחלפו. מוצא: ${destinationName}. יעד: ${originName}.`));
  }

  function shortcut(slot: SavedPlaceSlot, target: typeof field) {
    const place = saved?.[slot];
    if (place) choose(place, target, slot);
  }

  function beginSetup(slot: SavedPlaceSlot, target = field) {
    saveToken.current += 1;
    lastSaveTap.current = undefined;
    setSessionOnly(undefined);
    setSaveFailed(false);
    setConflictingChoice(false);
    setSetup({ slot, fromForm: mode === 'form' });
    setField(target);
    setQuery('');
    setFilter('All');
    setMode('search');
  }

  async function chooseResult(place: Place) {
    if (!setupSlot) {
      saveToken.current += 1;
      choose(place);
      return;
    }
    const now = Date.now();
    if (lastSaveTap.current?.slot === setupSlot && lastSaveTap.current?.id === place.id && now - lastSaveTap.current.at < 300) return;
    lastSaveTap.current = { slot: setupSlot, id: place.id, at: now };
    const token = ++saveToken.current;
    setSaveFailed(false);
    setSessionOnly(undefined);
    let value;
    try { value = await placesClient.setSavedPlace(setupSlot, place.id); }
    catch {
      if (saveToken.current === token) { lastSaveTap.current = undefined; setSaveFailed(true); }
      return;
    }
    if (saveToken.current !== token) return;
    if (!value) { lastSaveTap.current = undefined; setSaveFailed(true); return; }
    client.setQueryData<SavedPlaces>(savedPlacesQuery.queryKey, previous => ({ ...previous, [setupSlot]: value.place }));
    if (!value.persisted) { lastSaveTap.current = undefined; setSessionOnly(value.place); return; }
    setSessionOnly(undefined);
    setSetup(undefined);
    choose(value.place, field, setupSlot);
  }


  const matching = places.filter((place) => {
    if (!query.trim()) return true;
    if (filter === 'Stations') return place.kind === 'station';
    if (filter === 'Addresses') return place.kind === 'address';
    if (filter === 'Places') return (place.kind ?? 'place') === 'place';
    return true;
  });

  const SearchInput = nativeSheet ? SheetInput : TextInput;
  const searchMode = mode === 'search';
  const mapMode = mode === 'map';
  const from = field === 'origin';
  const fieldName=fieldLabel(field);
  const setupLabel = setupSlot ? savedLabel(setupSlot) : undefined;
  const hasQuery = Boolean(query.trim());
  const selectedId = picker?.savedSlot ? saved?.[picker.savedSlot]?.id
    : picker ? picker.selectedId : from ? origin.id : destination?.id;

  async function saveCurrentLocation() {
    if (!setupSlot || locating) return;
    const slot = setupSlot;
    Keyboard.dismiss();
    const token = ++saveToken.current;
    setLocating(true);
    setLocationError(false);
    setSaveFailed(false);
    setSessionOnly(undefined);
    try {
      let permission = typeof gps.getForegroundPermissionsAsync === 'function'
        ? await gps.getForegroundPermissionsAsync()
        : undefined;
      if (token !== saveToken.current) return;
      if (!permission || (!permission.granted && permission.canAskAgain !== false)) {
        permission = await gps.requestForegroundPermissionsAsync();
        if (token !== saveToken.current) return;
      }
      if (!permission.granted || permission.android?.accuracy === 'coarse' || permission.ios?.accuracy === 'reduced') {
        setLocationError(true);
        return;
      }
      let point: Point | undefined = deviceFix && locationStatus !== 'approximate' && validPoint(deviceFix)
        ? deviceFix
        : undefined;
      if (!point && typeof gps.getLastKnownPositionAsync === 'function') {
        const cached = await gps.getLastKnownPositionAsync({
          maxAge: locationMaxAgeMs,
          requiredAccuracy: locationMaxAccuracyM,
        }).catch(() => null);
        if (token !== saveToken.current) return;
        point = usableFix(cached);
      }
      if (!point) {
        const accuracy = gps.Accuracy.Balanced ?? gps.Accuracy.High;
        const { coords } = await withTimeout(
          gps.getCurrentPositionAsync({ accuracy, mayShowUserSettingsDialog: false }),
          locationTimeoutMs,
        );
        if (token !== saveToken.current) return;
        const candidate: Point = [coords.longitude, coords.latitude];
        if (!validPoint(candidate)) { setLocationError(true); return; }
        point = candidate;
      }
      const pin = makePin(point, t('Saved location', 'מיקום שמור'));
      if (!pin) { setLocationError(true); return; }
      setLocating(false);
      await chooseResult(pin);
      // Enrich the saved pin label in the background without blocking the save.
      void placesClient.resolveMapPoint(point).then(resolved => {
        if (!resolved?.name.trim() || resolved.name === pin.name) return;
        const current = client.getQueryData<SavedPlaces>(savedPlacesQuery.queryKey)?.[slot];
        if (current?.id !== pin.id) return;
        const updated = restorePin(pin.id, point, resolved.name);
        if (!updated) return;
        client.setQueryData<SavedPlaces>(savedPlacesQuery.queryKey, previous =>
          previous?.[slot]?.id === pin.id ? { ...previous, [slot]: updated } : previous);
        void placesClient.setSavedPlace(slot, updated.id).catch(() => {});
      }).catch(() => {});
    } catch {
      if (token === saveToken.current) setLocationError(true);
    } finally {
      if (token === saveToken.current) setLocating(false);
    }
  }

  function openMap() {
    cancelLocation();
    setConflictingChoice(false);
    Keyboard.dismiss();
    setMapPoint(undefined);
    const selected = placesClient.getMapPlace(selectedId)?.coordinates;
    setApproximateStart(!selected && !!deviceFix && locationStatus === 'approximate');
    setMapStart(selected ?? deviceFix ?? cameraHint ?? israelCenter);
    setMode('map');
  }

  if (mode==='time') return <PlanningViewport neutral>
    <ScrollView
      testID="new-ride-time-content"
      nestedScrollEnabled
      alwaysBounceVertical={false}
      onContentSizeChange={(_, height) => { if (height > 0) onTimeHeightChange?.(height); }}
    >
      <View style={[styles.pickerTop, { paddingTop: nativeSheet ? 0 : top }]}>
        <BackButton floating={false} onPress={stepBack} />
        <View style={styles.headingWrap}>
          <AtlasHeading title={t('Trip time', 'זמן הנסיעה')} />
        </View>
      </View>
      <TimeForm inPlanner schedule={schedule} stage={setSchedule} dismiss={()=>setMode('form')}/>
    </ScrollView>
  </PlanningViewport>;
  return (
    <PlanningViewport neutral={mode !== 'form' || inSheet}>
      {mode === 'form' && !inSheet && <View pointerEvents="none" style={StyleSheet.absoluteFill}><RouteMapPreview center={locationStatus==='denied' ? israelCenter : deviceFix ?? cameraHint ?? israelCenter} zoom={locationStatus==='denied' ? 6 : deviceFix ? (locationStatus === 'approximate' ? 11 : 14) : cameraHint ? 12 : 6} /></View>}
      {mode === 'form' && !inSheet && <PlanningTop><BrandBadge /></PlanningTop>}
      {mode !== 'form' && (
        <View style={[styles.pickerTop, searchMode && styles.pickerTopCompact, { paddingTop: (nativeSheet ? 0 : top) + (searchMode ? 0 : 4) }]}>
          <BackButton floating={false} onPress={stepBack} />
          <View style={styles.resultBody}>
            {searchMode ? (
              <Text accessibilityRole="header" numberOfLines={1} style={styles.navTitle}>
                {setupLabel ? t(`Set ${setupLabel}`, `הגדרת ${setupLabel}`) : from ? t('Starting point','נקודת מוצא') : t('Destination','יעד')}
              </Text>
            ) : (
              <AtlasHeading compact eyebrow={picker?.savedSlot ? undefined : from ? t('Field notes / From','אטלס / מוצא') : t('Field notes / To','אטלס / יעד')}
                title={setupLabel ? t(`Set ${setupLabel}`, `הגדרת ${setupLabel}`) : from ? t('Starting point','נקודת מוצא') : t('Destination','יעד')} />
            )}
          </View>
        </View>
      )}
      {mapMode && (
        <View style={styles.mapCanvas}>
          <OpenFreeMap center={mapStart} zoom={mapStart === israelCenter ? 6 : approximateStart ? 11 : 16} cameraMode="explore" onPickerCenter={p => setMapPoint(validPoint(p) ? p : undefined)} />
          <View pointerEvents="none" accessible={false} importantForAccessibility="no-hide-descendants" style={styles.crosshairLayer}>
            <View style={styles.crosshair}><View style={styles.crosshairDot} /></View>
          </View>
        </View>
      )}
      <View style={[
        styles.sheet,
        (searchMode || (mode === 'form' && inSheet)) && styles.fillSheet,
        mode === 'form' && !inSheet && styles.standaloneForm,
        searchMode && styles.searchSheet,
        mapMode && styles.mapSheet,
      ]}>
        {picker && conflictingChoice && <Text accessibilityRole="alert" style={styles.label}>{t('Choose a different starting point or destination.','בחרו מוצא או יעד אחרים.')}</Text>}
        {saveFailed && setupSlot && <Text accessibilityRole="alert" style={styles.muted}>{t('Couldn’t save this place. Select it again or choose another.', 'לא ניתן לשמור את המקום. נסו לבחור בו שוב או בחרו מקום אחר.')}</Text>}
        {sessionOnly && setupSlot && <View style={styles.saveNotice}>
          <Text accessibilityRole="alert">{t(`${savedLabel(setupSlot)} is saved for this session only.`,`${savedLabel(setupSlot)} נשמר לשימוש זמני בלבד.`)}</Text>
          <View style={styles.noticeActions}>
            <FeedbackPressable accessibilityRole="button" onPress={() => void chooseResult(sessionOnly)}>
              <Text>{t('Retry save','ניסיון שמירה נוסף')}</Text>
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" onPress={() => {
              saveToken.current += 1;
              const slot = setupSlot;
              setSetup(undefined); setSessionOnly(undefined); choose(sessionOnly, field, slot);
            }}><Text>{t('Use for now','שימוש זמני')}</Text></FeedbackPressable>
          </View>
        </View>}
        {mode === 'form' && !inSheet && <View style={styles.handle} />}
        {searchMode && (
          <View style={styles.searchField}>
            <Icon name="search" size={24} color={colors.inkMuted} />
            <SearchInput
              key={setupSlot ?? field}
              autoFocus={!!setupSlot}
              accessibilityLabel={setupLabel ? t(`Search for a place to save as ${setupLabel}`,`חיפוש מקום לשמירה בתור ${setupLabel}`) : t(`Search for a ${fieldName}`,`חיפוש ${fieldName}`)}
              placeholder={t('Place, address or stop','מקום, כתובת או תחנה')}
              placeholderTextColor={colors.inkMuted}
              returnKeyType="search"
              value={query}
              onChangeText={(text: string) => { cancelLocation(); setConflictingChoice(false); setQuery(text); if (!text.trim()) setFilter('All'); }}
              style={[styles.input, inputFace]}
            />
            {query.length > 0 && (
              <CloseButton accessibilityLabel={t('Clear search','ניקוי החיפוש')} onPress={() => { setQuery(''); setFilter('All'); }} />
            )}
          </View>
        )}
        <ScrollView
          key={mode}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={[styles.content, searchMode && styles.searchContent, { paddingBottom: Math.max(bottom + 14, 24) }]}
        >
          {mode === 'form' ? <>
            <View style={styles.row}>
              <View ref={heading} onLayout={focusNewRideHeading} accessible accessibilityRole="header" accessibilityLabel={t('New ride','נסיעה חדשה')} style={styles.headingWrap}>
                <AtlasHeading title={t('Where to?', 'לאן נוסעים?')} />
              </View>
              {inSheet && onClose && (
                <CloseButton accessibilityLabel={t('Close','סגירה')} onPress={onClose} />
              )}
            </View>
            <View style={styles.endpointLedger}>
              <Animated.View layout={morph.layout} testID="new-ride-origin-group" style={styles.endpointGroup}>
                <FeedbackPressable testID="new-ride-origin" style={styles.field} accessibilityRole="button" onPress={() => search('origin')}>
                  <View style={styles.rail}><View style={styles.originDot} /></View>
                  <View style={styles.fieldBody}>
                    <Text style={styles.label}>{t('FROM','מוצא')}</Text>
                    <View style={styles.originValue}>
                      {origin.id === currentLocation.id && <Icon name="locate" size={16} color={colors.accent} />}
                      <Text numberOfLines={1} style={styles.value}>{origin.id==='current-location' ? t(origin.name,'המיקום הנוכחי') : origin.name}</Text>
                    </View>
                  </View>
                </FeedbackPressable>
                <View style={styles.shortcutIndent}>
                  <Animated.View layout={morph.layout} style={styles.chipRow}>
                    <SavedPlaceShortcuts field="origin" iconOnly saved={saved} retry={savedError ? () => void retrySaved() : undefined} activeSlot={endpoints.origin.shortcut?.slot} choose={(slot) => shortcut(slot, 'origin')}
                      setup={(slot) => beginSetup(slot, 'origin')} />
                  </Animated.View>
                </View>
              </Animated.View>
              <View style={styles.swapRow}>
                <View pointerEvents="none" style={styles.swapRule} />
                <FeedbackPressable
                  testID="new-ride-swap"
                  accessibilityRole="button"
                  accessibilityLabel={t('Swap starting point and destination', 'החלפה בין מוצא ליעד')}
                  disabled={!destination}
                  onPress={swapEndpoints}
                  style={[styles.swapButton, !destination && styles.swapButtonDisabled]}
                >
                  <Animated.View style={reducedMotion === false ? swapIconStyle : undefined}>
                    <Icon name="swap" size={20} color={destination ? colors.ink : atlas.muted} />
                  </Animated.View>
                </FeedbackPressable>
              </View>
              <Animated.View layout={morph.layout} testID="new-ride-destination-group" style={styles.endpointGroup}>
                <FeedbackPressable testID="new-ride-destination" style={styles.field} accessibilityRole="button" onPress={() => search('destination')}>
                  <View style={styles.rail}><Icon name="pin" size={21} color={colors.accent} /></View>
                  <View style={styles.fieldBody}>
                    <Text style={styles.label}>{t('TO','יעד')}</Text>
                    <Text numberOfLines={1} style={[styles.value, !destination && styles.placeholder]}>{destination?.name ?? t('Choose destination','בחירת יעד')}</Text>
                  </View>
                </FeedbackPressable>
                <View style={styles.shortcutIndent}>
                  <Animated.View layout={morph.layout} style={styles.chipRow}>
                    <SavedPlaceShortcuts field="destination" iconOnly saved={saved} retry={savedError ? () => void retrySaved() : undefined} activeSlot={endpoints.destination.shortcut?.slot} choose={(slot) => shortcut(slot, 'destination')}
                      setup={(slot) => beginSetup(slot, 'destination')} />
                  </Animated.View>
                </View>
              </Animated.View>
            </View>
            <Animated.View layout={morph.layout} testID="new-ride-actions-frame" style={styles.actionsFrame}>
              <FeedbackPressable accessibilityRole="button" accessibilityLabel={scheduleLabel(schedule)} accessibilityHint={t('Change departure or arrival time','שינוי זמן יציאה או הגעה')} style={styles.schedulePill} onPress={()=>setMode('time')}>
                <Icon name="calendar" size={17} color={atlas.muted}/>
                <Text style={styles.scheduleText}>{scheduleLabel(schedule)}</Text>
                <Icon name="chevronDown" size={14} color={atlas.muted}/>
              </FeedbackPressable>
              {openFailed && <Text accessibilityRole="alert" style={styles.muted}>{t('Couldn’t open routes. Try again.','לא ניתן לפתוח מסלולים. נסו שוב.')}</Text>}
              {sameEndpoint && <Text accessibilityLiveRegion="polite" style={styles.label}>{t('Choose a different starting point or destination.','בחרו מוצא או יעד אחרים.')}</Text>}
              <PlanningButton
                label={t('Find routes','חיפוש מסלולים')}
                showNavigationMark
                disabled={!destination || sameEndpoint}
                onPress={() => {
                  if (!destination || sameEndpoint) return;
                  const now = Date.now();
                  if (now - lastSubmitAt.current < 300) return;
                  lastSubmitAt.current = now;
                  playHaptic('light');
                  setOpenFailed(false);
                  try {
                  router.push({ pathname: '/plan/results', params: { ...(schedule ? {timeMode:schedule.mode,timeAt:String(schedule.at)} : {}), ...(deviceFix && (origin.id === 'current-location' || destination.id === 'current-location') ? { fixKey: rememberFix(deviceFix) } : {}), destinationId: destination.id, originId: origin.id, origin: origin.id.startsWith('pin-') ? '' : origin.name } });
                  } catch { lastSubmitAt.current = 0; setOpenFailed(true); }
                }}
              />
            </Animated.View>
          </> : null}
          {mode === 'search' ? <>
            {setupLabel && <Text style={styles.muted}>{t(`Choose a place to save as ${setupLabel}.`,`בחרו מקום לשמירה בתור ${setupLabel}.`)}</Text>}
            {!hasQuery && (
              <View style={styles.shortcuts}>
                {(from || setupSlot) && (
                  <FeedbackPressable accessibilityRole="button" disabled={locating} onPress={() => setupSlot ? void saveCurrentLocation() : choose(currentLocation)} style={styles.action}>
                    <Icon name="locate" size={22} color={colors.accent} />
                    <Text style={styles.actionText}>{locating ? t('Locating…','מאתר מיקום…') : t('Current location','המיקום הנוכחי')}</Text>
                  </FeedbackPressable>
                )}
                {locationError && <Text accessibilityRole="alert" style={styles.muted}>{t('Couldn’t get your precise location. Check permissions or choose on map.', 'לא ניתן לאתר את המיקום המדויק. בדקו הרשאות או בחרו במפה.')}</Text>}
                {!setupSlot && <SavedPlaceShortcuts field={field} saved={saved} retry={savedError ? () => void retrySaved() : undefined} selectedId={picker?.selectedId} activeSlot={endpoints[field].shortcut?.slot}
                  choose={(slot) => shortcut(slot, field)} setup={beginSetup} />}
              </View>
            )}
            <FeedbackPressable accessibilityRole="button" onPress={openMap} style={styles.action}>
              <Icon name="map" size={22} color={colors.accent} />
              <Text style={styles.actionText}>{t('Choose on map','בחירה במפה')}</Text>
            </FeedbackPressable>
            {hasQuery && (
              <SegmentedControl<Filter> role="button" size="compact" wrap value={filter} onChange={setFilter}
                options={filters.map(item => ({
                  value: item,
                  label: t(item, {All:'הכול', Places:'מקומות', Addresses:'כתובות', Stations:'תחנות'}[item]),
                }))} />
            )}
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.sectionTitle}>
              {loading ? t('Searching…','בחיפוש…') : error ? t('Search unavailable','החיפוש אינו זמין') : hasQuery ? t(`${matching.length} matching ${matching.length === 1 ? 'place' : 'places'}`,`תוצאות מתאימות: ${matching.length}`) : t('Suggested places','מקומות מוצעים')}
            </Text>
            {loading ? <GhostList count={4} leading /> : null}
            {error ? <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Retry place search','ניסיון נוסף לחיפוש מקום')} onPress={() => void searchResults.refetch()} style={styles.action}><Text style={styles.value}>{t('Retry search','חיפוש מחדש')}</Text></FeedbackPressable> : null}
            {!loading && !error && !matching.length ? <Text style={styles.muted}>{t('Try another search or choose on the map.','נסו חיפוש אחר או בחרו במפה.')}</Text> : null}
            {!loading && !error && matching.map((place) => (
              <FeedbackPressable key={place.id} accessibilityRole="button" onPress={() => void chooseResult(place)} style={styles.result}>
                <View style={styles.marker}>
                  <Icon name={place.mode ?? 'pin'} size={21} color={colors.inkMuted} />
                </View>
                <View style={styles.resultBody}>
                  <Text style={styles.value}>{place.name}</Text>
                  <Text style={styles.muted}>{place.detail}</Text>
                </View>
              </FeedbackPressable>
            ))}
          </> : null}
          {mode === 'map' ? <>
            <Text style={styles.label}>{from ? t('STARTING POINT','נקודת מוצא') : t('DESTINATION','יעד')}</Text>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.heading}>{settled?.place?.name ?? t('Move the map under the crosshair','הזיזו את המפה מתחת לכוונת')}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.muted}>{settled ? settled.place ? settled.place.detail : t('No address found. Move the pin or search by name.','לא נמצאה כתובת. הזיזו את הסמן או חפשו לפי שם.') : mapPoint ? t('Finding address…','בחיפוש כתובת…') : t('Waiting for the map…','בהמתנה למפה…')}</Text>
            <PlanningButton label={setupLabel ? t(`Save ${setupLabel}`,`שמירת ${setupLabel}`) : t(`Set ${fieldName}`,`בחירת ${fieldName}`)} disabled={!settled?.place}
              onPress={() => { if (settled?.place) void chooseResult(settled.place); }} />
            <View style={styles.mapSecondary}>
              {settled && !settled.place && <FeedbackPressable accessibilityRole="button" style={styles.mapLink} onPress={() => { setAddressLookup(undefined); setAttempt(n => n+1); }}><Text style={styles.mapLinkText}>{t('Retry address lookup','ניסיון נוסף לאיתור הכתובת')}</Text></FeedbackPressable>}
              <FeedbackPressable accessibilityRole="button" style={styles.mapLink} onPress={() => setMode('search')}><Text style={styles.mapLinkText}>{t('Search by name','חיפוש לפי שם')}</Text></FeedbackPressable>
            </View>
          </> : null}
        </ScrollView>
      </View>
    </PlanningViewport>
  );
}

const useStyles = themedStyles(({ atlas, colors, buttons, typography }) => StyleSheet.create({
  saveNotice: { gap: 8, padding: 12 },
  noticeActions: { flexDirection: 'row', gap: 20 },
  pickerTop: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: atlas.gutter, gap: 8, paddingBottom: 10, backgroundColor:atlas.paper },
  pickerTopCompact: { paddingBottom: spacing.xs, minHeight: 44 },
  navTitle: { fontSize: typeSize.sectionTitle, fontWeight: typeWeight.bold, color: atlas.ink },
  direction: { fontSize: typeSize.hint, fontWeight: typeWeight.extrabold, letterSpacing: 1.3, color: colors.inkMuted },
  title: { fontSize: typeSize.compactDisplay, fontWeight: typeWeight.extrabold, color: colors.ink },
  sectionTitle: { fontSize: typeSize.cardTitle, fontWeight: typeWeight.bold, color: colors.ink, paddingTop: 8 },
  shortcuts: { gap: 10 },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 },
  actionText: { fontSize: typeSize.body, fontWeight: typeWeight.semibold, color: colors.accent },
  sheet: { marginTop: 'auto', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: atlas.paper, paddingTop: 10 },
  fillSheet: { paddingTop: 0, flex: 1, marginTop: 0, minHeight: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  standaloneForm: { maxHeight: '75%' },
  searchSheet: { paddingTop: 2 },
  searchContent: { paddingTop: 7 },
  crosshairLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  crosshair: { width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.surface, alignItems:'center',justifyContent:'center' },
  crosshairDot: {width: 8,height: 8,borderRadius: 4,backgroundColor:colors.ink},
  mapSecondary: { flexDirection:'row', flexWrap:'wrap',justifyContent:'center',gap:12 },
  mapLink: { minHeight:44, justifyContent:'center', paddingHorizontal:6 },
  mapLinkText: { color:colors.ink, fontSize:typeSize.label, fontWeight:typeWeight.semibold },
  mapCanvas: { flex: 1, minHeight: 0, marginTop: 6, overflow: 'hidden', backgroundColor: colors.mapBg },
  mapSheet: { maxHeight: '48%', marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  handle: { width: 38, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: atlas.rule },
  content: { gap: spacing.md, paddingTop: spacing.sm, paddingHorizontal: atlas.gutter },
  endpointLedger: { backgroundColor: atlas.paper, borderTopWidth: 1, borderBottomWidth: 1, borderColor: atlas.rule },
  endpointGroup: { gap: 4, paddingVertical: spacing.xs },
  swapRow: { height: 0, justifyContent: 'center', zIndex: 2 },
  swapRule: { height: 1, backgroundColor: atlas.rule, marginEnd: 52 },
  swapButton: { ...buttons.secondary, position: 'absolute', end: 0, width: 44, height: 44, borderRadius: radii.pill, backgroundColor: atlas.soft, borderWidth: 1, borderColor: atlas.rule },
  swapButtonDisabled: { opacity: 0.45 },
  rail: { width: 22, alignItems: 'center', justifyContent: 'center', paddingTop: 2 },
  originDot: { width: 13, height: 13, borderRadius: radii.pill, borderWidth: 3, borderColor: colors.inkMuted },
  field: { flexDirection: 'row', alignItems: 'center', minHeight: atlas.touch, paddingVertical: spacing.xs, paddingEnd: 48, gap: spacing.sm },
  fieldBody: { flex: 1, gap: 2, minWidth: 0 },
  shortcutIndent: { paddingStart: 28, paddingEnd: 48 },
  chipRow: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', gap: 4 },
  actionsFrame: { gap: spacing.md },
  schedulePill: { alignSelf: 'flex-start', flexDirection: 'row', alignItems: 'center', gap: spacing.xs, minHeight: 44, paddingHorizontal: spacing.md, borderRadius: radii.pill, backgroundColor: atlas.soft },
  scheduleText: { ...typography.body, fontSize: typeSize.description, color: atlas.ink, flexShrink: 1 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  headingWrap: { flex: 1, minWidth: 0 },
  heading: { fontSize: typeSize.display, fontWeight: typeWeight.extrabold, color: colors.ink },
  label: { ...typography.atlasKicker, color: atlas.muted },
  value: { ...typography.atlasFact, lineHeight: 22, flexShrink: 1, color: atlas.ink },
  placeholder: { color: atlas.muted, fontWeight: typeWeight.medium },
  input: { flex: 1, minWidth: 0, minHeight: 46, color: colors.ink, fontSize: typeSize.cardTitle },
  searchField: { marginHorizontal: atlas.gutter, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingStart: 14, paddingEnd: 4, borderRadius: atlas.radius, borderWidth: 1, borderColor: atlas.rule, backgroundColor: colors.surface },
  muted: { fontSize: typeSize.label, color: colors.inkSubtle },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
  marker: { backgroundColor: atlas.soft, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  originValue: { flexDirection: 'row', alignItems: 'center', gap: 7, minHeight: 22 },
  resultBody: { flex: 1, gap: 3 },
  mapTarget: { position: 'absolute', top: '47%', right: 20, borderRadius: 24, backgroundColor: colors.surface, width: 48, height: 48, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
}));
