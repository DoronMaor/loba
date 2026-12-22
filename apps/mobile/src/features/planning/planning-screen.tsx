import { OpenFreeMap } from '../home/open-free-map';
import { israelCenter } from '../home/initial-camera';
import { retainPin, validPoint, type Point } from '@/api/map-pins';
import { useInputTypeface } from '@/components/app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { savedPlaceLabels, type SavedPlaces, type SavedPlaceSlot } from '@/api/saved-place-store';
import { SelectionOption } from '@/components/selection-option';
import { colors } from '@/theme';
import { RouteMapPreview } from './route-map-preview';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { BackButton } from '@/components/back-button';
import { SheetInput } from './planning-sheet-controls';
import { savedPlacesQuery } from '@/api/saved-places-query';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { confirmSelection } from '@/components/selection-feedback';
import { useCallback, useEffect, useImperativeHandle, useLayoutEffect, useRef, useState, type Ref } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { AccessibilityInfo, ActivityIndicator, BackHandler, Keyboard, ScrollView, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMorph } from '@/animations/use-morph';

import { placesClient } from '@/api/places-client';
import { useDeviceLocation, useLocationStatus } from '../home/use-device-location';
import { rememberFix } from './planning-location-handoff';
import { Icon } from '@/components/icon';
import { BrandBadge } from '@/components/brand/wordmark';
import { PrivateRideControl } from './private-ride-control';
import { PlanningButton, PlanningTop, PlanningViewport, SavedPlaceShortcuts } from './planning-ui';

type Place = Awaited<ReturnType<typeof placesClient.searchPlaces>>[number];
type Endpoint = { manual?: Place; shortcut?: { slot: SavedPlaceSlot; place: Place } };
type Mode = 'form' | 'search' | 'map';
type Filter = 'All' | 'Places' | 'Addresses' | 'Stations';

const filters: Filter[] = ['All', 'Places', 'Addresses', 'Stations'];


export function PlanningScreen({ picker, inSheet = false, nativeSheet = false, onClose, onExpandedChange, backActionRef }: {
  picker?: { field: 'origin' | 'destination'; selectedId?: string; onChoose: (place: Place) => void; onBack: () => void };
  inSheet?: boolean; nativeSheet?: boolean; onClose?: () => void; onExpandedChange?: (expanded: boolean) => void; backActionRef?: Ref<() => boolean> } = {}) {
  const { top, bottom } = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>(picker ? 'search' : 'form');
  const [setup, setSetup] = useState<{ slot: SavedPlaceSlot; fromForm: boolean }>();
  const setupSlot = setup?.slot;
  const [sessionOnly, setSessionOnly] = useState<Place>();
  const heading = useRef<React.ComponentRef<typeof View>>(null);
  const requestedHeadingFocus = useRef(false);
  function focusNewRideHeading() {
    if (!nativeSheet || requestedHeadingFocus.current) return;
    requestedHeadingFocus.current = true;
    const target = heading.current;
    void AccessibilityInfo.isScreenReaderEnabled().then(enabled => {
      if (enabled && target && heading.current === target) AccessibilityInfo.sendAccessibilityEvent(target, 'focus');
    }).catch(() => {});
  }
  const submitting = useRef(false);
  const [openingResults, setOpeningResults] = useState(false);
  const [openFailed, setOpenFailed] = useState(false);
  useFocusEffect(useCallback(() => { submitting.current = false; setOpeningResults(false); }, []));
  const [saving, setSaving] = useState(false);
  const stepBack = useCallback(() => {
    if (mode === 'form') return false;
    if (saving) return true;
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
  }, [mode, picker, saving, setup]);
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
  const sameEndpoint = !!destination && (origin.id === destination.id ||
    (!!origin.coordinates && !!destination.coordinates &&
      origin.coordinates.every((coordinate, axis) => coordinate === destination.coordinates![axis])));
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
    const timer = setTimeout(() => {
      void placesClient.resolveMapPoint(mapPoint).then(place => { if (active) setAddressLookup({point:mapPoint,place}); },
        () => { if (active) setAddressLookup({point:mapPoint}); });
    }, 350);
    return () => { active = false; clearTimeout(timer); };
  }, [mode, mapPoint, attempt]);
  const settled = addressLookup?.point === mapPoint ? addressLookup : undefined;
  const [filter, setFilter] = useState<Filter>('All');
  const [pickup, setPickup] = useState(false);
  const [dropoff, setDropoff] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const morph = useMorph();

  const searchResults = useQuery({
    queryKey: ['planning-places', query.trim()],
    queryFn: () => placesClient.searchPlaces(query.trim()),
    enabled: mode === 'search',
  });
  const places = searchResults.data ?? [];
  const loading = searchResults.isPending;
  const error = searchResults.isError;

  useLayoutEffect(() => {
    onExpandedChange?.(mode !== 'form');
  }, [mode, onExpandedChange]);

  function search(nextField: typeof field) {
    setField(nextField);
    setSetup(undefined);
    setQuery('');
    setFilter('All');
    setMode('search');
  }

  function choose(place: Place, target = field, slot?: SavedPlaceSlot) {
    confirmSelection();
    Keyboard.dismiss();
    if (picker) return picker.onChoose(place);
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

  function shortcut(slot: SavedPlaceSlot, target: typeof field) {
    const place = saved?.[slot];
    if (place) choose(place, target, slot);
  }

  function beginSetup(slot: SavedPlaceSlot, target = field) {
    setSessionOnly(undefined);
    setSetup({ slot, fromForm: mode === 'form' });
    setField(target);
    setQuery('');
    setFilter('All');
    setMode('search');
  }

  async function chooseResult(place: Place) {
    if (saving) return;
    if (setupSlot) {
      setSaving(true);
      let value;
      try { value = await placesClient.setSavedPlace(setupSlot, place.id); }
      finally { setSaving(false); }
      if (!value) return;
      client.setQueryData<SavedPlaces>(savedPlacesQuery.queryKey, previous => ({ ...previous, [setupSlot]: value.place }));
      if (!value.persisted) { setSessionOnly(value.place); return; }
      setSessionOnly(undefined);
      setSetup(undefined);
      choose(value.place, field, setupSlot);
      return;
    }
    choose(place);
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
  const fieldName = from ? 'starting point' : 'destination';
  const setupLabel = setupSlot ? savedPlaceLabels[setupSlot] : undefined;
  const hasQuery = Boolean(query.trim());
  const selectedId = picker ? picker.selectedId : from ? origin.id : destination?.id;

  function openMap() {
    Keyboard.dismiss();
    setMapPoint(undefined);
    const selected = placesClient.getMapPlace(selectedId)?.coordinates;
    setApproximateStart(!selected && !!deviceFix && locationStatus === 'approximate');
    setMapStart(selected ?? deviceFix ?? cameraHint ?? israelCenter);
    setMode('map');
  }

  return (
    <PlanningViewport neutral={mode !== 'form' || inSheet}>
      {mode === 'form' && !inSheet && <View pointerEvents="none" style={StyleSheet.absoluteFill}><RouteMapPreview /></View>}
      {mode === 'form' && !inSheet && <PlanningTop><BrandBadge /></PlanningTop>}
      {mode !== 'form' && (
        <View style={[styles.pickerTop, { paddingTop: (nativeSheet ? 0 : top) + 4 }]}>
          <BackButton floating={false} onPress={stepBack} />
          <View style={styles.resultBody}>
            <Text style={styles.direction}>{from ? 'FROM' : 'TO'}</Text>
            <Text accessibilityRole="header" style={styles.title}>{setupLabel ? `Set ${setupLabel}` : from ? 'Starting point' : 'Destination'}</Text>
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
        {sessionOnly && setupSlot && <View style={styles.saveNotice}>
          <Text accessibilityRole="alert">{savedPlaceLabels[setupSlot]} is saved for this session only.</Text>
          <View style={styles.noticeActions}>
            <FeedbackPressable accessibilityRole="button" disabled={saving} onPress={() => void chooseResult(sessionOnly)}>
              <Text>Retry save</Text>
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" disabled={saving} onPress={() => {
              const slot = setupSlot;
              setSetup(undefined); setSessionOnly(undefined); choose(sessionOnly, field, slot);
            }}><Text>Use for now</Text></FeedbackPressable>
          </View>
        </View>}
        {mode === 'form' && !inSheet && <View style={styles.handle} />}
        {searchMode && (
          <View style={styles.searchField}>
            <Icon name="search" size={24} color={colors.inkMuted} />
            <SearchInput
              key={setupSlot ?? field}
              autoFocus={!!setupSlot}
              accessibilityLabel={setupLabel ? `Search for a place to save as ${setupLabel}` : `Search for a ${fieldName}`}
              placeholder="Place, address or stop"
              placeholderTextColor={colors.inkMuted}
              returnKeyType="search"
              value={query}
              onChangeText={(text: string) => { setQuery(text); if (!text.trim()) setFilter('All'); }}
              style={[styles.input, inputFace]}
            />
            {query.length > 0 && (
              <FeedbackPressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => { setQuery(''); setFilter('All'); }} style={styles.clearSearch}>
                <Text style={styles.close}>×</Text>
              </FeedbackPressable>
            )}
          </View>
        )}
        <ScrollView key={mode} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, searchMode && styles.searchContent, { paddingBottom: Math.max(bottom + 14, 24) }]}>
          {mode === 'form' ? <>
            <View ref={heading} onLayout={focusNewRideHeading} accessible accessibilityRole="header" accessibilityLabel="New ride" style={styles.row}><Text style={styles.heading}>New ride</Text></View>
            <Animated.View layout={morph.layout} testID="new-ride-origin-group" style={styles.endpointGroup}>
              <FeedbackPressable testID="new-ride-origin" style={styles.field} accessibilityRole="button" onPress={() => search('origin')}>
                <Text style={styles.label}>FROM</Text>
                <View style={styles.originValue}>
                  {origin.id === currentLocation.id && <Icon name="locate" size={17} color={colors.accent} />}
                  <Text style={styles.value}>{origin.name}</Text>
                </View>
              </FeedbackPressable>
              <PrivateRideControl direction="to" enabled={pickup} onToggle={setPickup} timing={{ minutes, onChange: setMinutes }}>
                <SavedPlaceShortcuts field="origin" iconOnly saved={saved} retry={savedError ? () => void retrySaved() : undefined} activeSlot={endpoints.origin.shortcut?.slot} choose={(slot) => shortcut(slot, 'origin')}
                  setup={(slot) => beginSetup(slot, 'origin')} />
              </PrivateRideControl>
            </Animated.View>
            <Animated.View layout={morph.layout} testID="new-ride-destination-group" style={styles.endpointGroup}>
              <FeedbackPressable testID="new-ride-destination" style={styles.field} accessibilityRole="button" onPress={() => search('destination')}><Text style={styles.label}>TO</Text><Text style={styles.value}>{destination?.name ?? 'Where to?'}</Text></FeedbackPressable>
              <PrivateRideControl direction="from" enabled={dropoff} onToggle={setDropoff}>
                <SavedPlaceShortcuts field="destination" iconOnly saved={saved} retry={savedError ? () => void retrySaved() : undefined} activeSlot={endpoints.destination.shortcut?.slot} choose={(slot) => shortcut(slot, 'destination')}
                  setup={(slot) => beginSetup(slot, 'destination')} />
              </PrivateRideControl>
            </Animated.View>
            <Animated.View layout={morph.layout} testID="new-ride-actions-frame" style={styles.endpointGroup}>
              {openFailed && <Text accessibilityRole="alert" style={styles.muted}>Couldn’t open routes. Try again.</Text>}
              {sameEndpoint && <Text accessibilityLiveRegion="polite" style={styles.label}>Choose a different starting point or destination.</Text>}
              <PlanningButton
                label={openingResults ? "Finding routes…" : "Find routes"} busy={openingResults}
                showNavigationMark
                disabled={!destination || sameEndpoint || openingResults}
                onPress={() => {
                  if (!destination || sameEndpoint || submitting.current) return;
                  submitting.current = true; setOpeningResults(true); setOpenFailed(false);
                  try {
                  router.push({ pathname: '/plan/results', params: { ...(deviceFix && (origin.id === 'current-location' || destination.id === 'current-location') ? { fixKey: rememberFix(deviceFix) } : {}), destinationId: destination.id, originId: origin.id, origin: origin.id.startsWith('pin-') ? '' : origin.name, pickup: pickup ? String(minutes) : '', dropoff: dropoff ? '1' : '' } });
                  } catch { submitting.current = false; setOpeningResults(false); setOpenFailed(true); }
                }}
              />
            </Animated.View>
          </> : null}
          {mode === 'search' ? <>
            {setupLabel && <Text style={styles.muted}>Choose a place to save as {setupLabel}.</Text>}
            {!hasQuery && !setupLabel && (
              <View style={styles.shortcuts}>
                {from && (
                  <FeedbackPressable accessibilityRole="button" onPress={() => choose(currentLocation)} style={styles.action}>
                    <Icon name="locate" size={22} color={colors.accent} />
                    <Text style={styles.actionText}>Current location</Text>
                  </FeedbackPressable>
                )}
                <SavedPlaceShortcuts field={field} saved={saved} retry={savedError ? () => void retrySaved() : undefined} selectedId={picker?.selectedId} activeSlot={endpoints[field].shortcut?.slot}
                  choose={(slot) => shortcut(slot, field)} setup={beginSetup} />
              </View>
            )}
            <FeedbackPressable accessibilityRole="button" onPress={openMap} style={styles.action}>
              <Icon name="map" size={22} color={colors.accent} />
              <Text style={styles.actionText}>Choose on map</Text>
            </FeedbackPressable>
            {hasQuery && (
              <View style={styles.filters}>
                {filters.map((item) => (
                  <SelectionOption key={item} selected={filter === item} onPress={() => setFilter(item)} style={styles.chip}>
                    {(color) => <Text style={[styles.muted, { color }]}>{item}</Text>}
                  </SelectionOption>
                ))}
              </View>
            )}
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.sectionTitle}>
              {loading ? 'Searching…' : error ? 'Search unavailable' : hasQuery ? `${matching.length} matching ${matching.length === 1 ? 'place' : 'places'}` : 'Suggested places'}
            </Text>
            {loading ? <ActivityIndicator color={colors.ink} /> : null}
            {error ? <FeedbackPressable accessibilityRole="button" accessibilityLabel="Retry place search" onPress={() => void searchResults.refetch()} style={styles.action}><Text style={styles.value}>Retry search</Text></FeedbackPressable> : null}
            {!loading && !error && !matching.length ? <Text style={styles.muted}>Try another search or choose on the map.</Text> : null}
            {!loading && !error && matching.map((place) => (
              <FeedbackPressable key={place.id} accessibilityRole="button" disabled={saving} onPress={() => void chooseResult(place)} style={styles.result}>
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
            <Text style={styles.label}>{from ? 'STARTING POINT' : 'DESTINATION'}</Text>
            <Text accessibilityRole="header" accessibilityLiveRegion="polite" style={styles.heading}>{settled?.place?.name ?? 'Move the map under the crosshair'}</Text>
            <Text accessibilityLiveRegion="polite" style={styles.muted}>{settled ? settled.place ? settled.place.detail : 'No address found. Move the pin or search by name.' : mapPoint ? 'Finding address…' : 'Waiting for the map…'}</Text>
            <PlanningButton label={setupLabel ? `Save ${setupLabel}` : `Set ${fieldName}`} disabled={!settled?.place || saving}
              onPress={() => { if (settled?.place) void chooseResult(settled.place); }} />
            <View style={styles.mapSecondary}>
              {settled && !settled.place && <FeedbackPressable accessibilityRole="button" style={styles.mapLink} onPress={() => { setAddressLookup(undefined); setAttempt(n => n+1); }}><Text style={styles.mapLinkText}>Retry address lookup</Text></FeedbackPressable>}
              <FeedbackPressable accessibilityRole="button" style={styles.mapLink} onPress={() => setMode('search')}><Text style={styles.mapLinkText}>Search by name</Text></FeedbackPressable>
            </View>
          </> : null}
        </ScrollView>
      </View>
    </PlanningViewport>
  );
}

const styles = StyleSheet.create({
  saveNotice: { gap: 8, padding: 12 },
  noticeActions: { flexDirection: 'row', gap: 20 },
  pickerTop: { flexDirection: 'row', alignItems: 'center', paddingHorizontal: 18, gap: 8, paddingBottom: 10 },
  direction: { fontSize: typeSize.hint, fontWeight: typeWeight.extrabold, letterSpacing: 1.3, color: colors.inkMuted },
  title: { fontSize: typeSize.compactDisplay, fontWeight: typeWeight.extrabold, color: colors.ink },
  sectionTitle: { fontSize: typeSize.cardTitle, fontWeight: typeWeight.bold, color: colors.ink, paddingTop: 8 },
  shortcuts: { gap: 10 },
  action: { flexDirection: 'row', alignItems: 'center', minHeight: 44, gap: 12 },
  actionText: { fontSize: typeSize.body, fontWeight: typeWeight.semibold, color: colors.accent },
  sheet: { marginTop: 'auto', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: colors.bgNeutral, paddingTop: 10 },
  fillSheet: { paddingTop: 0, flex: 1, marginTop: 0, minHeight: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  standaloneForm: { maxHeight: '75%' },
  searchSheet: { paddingTop: 6 },
  searchContent: { paddingTop: 7 },
  crosshairLayer: { ...StyleSheet.absoluteFill, alignItems: 'center', justifyContent: 'center' },
  crosshair: { width: 28, height: 28, borderRadius: 14, borderWidth: 3, borderColor: colors.ink, backgroundColor: colors.surface, alignItems:'center',justifyContent:'center' },
  crosshairDot: {width: 8,height: 8,borderRadius: 4,backgroundColor:colors.ink},
  mapSecondary: { flexDirection:'row', flexWrap:'wrap',justifyContent:'center',gap:12 },
  mapLink: { minHeight:44, justifyContent:'center', paddingHorizontal:6 },
  mapLinkText: { color:colors.ink, fontSize:typeSize.label, fontWeight:typeWeight.semibold },
  mapCanvas: { flex: 1, minHeight: 0, marginTop: 6, overflow: 'hidden', backgroundColor: colors.mapBg },
  mapSheet: { maxHeight: '48%', marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  handle: { width: 38, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: colors.controlBorder },
  content: { gap: 12, paddingTop: 12, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { fontSize: typeSize.display, fontWeight: typeWeight.extrabold, color: colors.ink },
  close: { fontSize: typeSize.heroSmall, color: colors.ink },
  endpointGroup: { gap: 4 },
  field: { borderRadius: 14, backgroundColor: colors.surfaceMuted, padding: 12, gap: 5 },
  label: { fontSize: typeSize.eyebrow, fontWeight: typeWeight.bold, color: colors.inkSubtle },
  value: { flexShrink: 1, fontSize: typeSize.body, fontWeight: typeWeight.bold, color: colors.ink },
  input: { flex: 1, minHeight: 45, color: colors.ink, fontSize: typeSize.cardTitle },
  searchField: { marginHorizontal: 18, marginBottom: 8, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: colors.controlBorder, backgroundColor: colors.surface },
  clearSearch: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  muted: { fontSize: typeSize.label, color: colors.inkSubtle },
  chip: { borderRadius: 22, paddingHorizontal: 10, minHeight: 44, alignItems: 'center', justifyContent: 'center', backgroundColor: colors.surfaceMuted },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  result: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingVertical: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border },
  marker: { backgroundColor: colors.surfaceMuted, width: 38, height: 38, borderRadius: 19, alignItems: 'center', justifyContent: 'center' },
  originValue: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  resultBody: { flex: 1, gap: 3 },
  mapTarget: { position: 'absolute', top: '47%', right: 20, borderRadius: 24, backgroundColor: colors.surface, width: 48, height: 48, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
});
