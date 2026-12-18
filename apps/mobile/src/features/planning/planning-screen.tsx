import { RouteMapPreview } from './route-map-preview';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { BackButton } from '@/components/back-button';
import { SheetScroll, SheetInput } from './planning-sheet-controls';
import { useQuery } from '@tanstack/react-query';
import { confirmSelection } from '@/components/selection-feedback';
import { useCallback, useEffect, useImperativeHandle, useMemo, useState, type Ref } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ActivityIndicator, BackHandler, Keyboard, PanResponder, ScrollView, StyleSheet, Text, TextInput, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useMorph } from '@/animations/use-morph';

import { mockApi } from '@/api';
import { Icon } from '@/components/icon';
import { BrandBadge } from '@/components/brand/wordmark';
import { PrivateRideControl } from './private-ride-control';
import { PlanningButton, PlanningTop, PlanningViewport, SavedPlaceShortcuts, type SavedPlaceLabel } from './planning-ui';

type Place = Awaited<ReturnType<typeof mockApi.searchPlaces>>[number];
type Mode = 'form' | 'search' | 'map';
type Filter = 'All' | 'Places' | 'Addresses' | 'Stations';

const filters: Filter[] = ['All', 'Places', 'Addresses', 'Stations'];
const stationPattern = /station|stop|savidor/i;

export function PlanningScreen({ inSheet = false, nativeSheet = false, onClose, onExpandedChange, backActionRef }: { inSheet?: boolean; nativeSheet?: boolean; onClose?: () => void; onExpandedChange?: (expanded: boolean) => void; backActionRef?: Ref<() => boolean> } = {}) {
  const { top, bottom } = useSafeAreaInsets();
  const [mode, setMode] = useState<Mode>('form');
  const stepBack = useCallback(() => {
    if (mode === 'form') return false;
    Keyboard.dismiss();
    setMode(mode === 'map' ? 'search' : 'form');
    return true;
  }, [mode]);
  useImperativeHandle(backActionRef, () => stepBack, [stepBack]);
  useFocusEffect(useCallback(() => {
    if (inSheet) return;
    const subscription = BackHandler.addEventListener('hardwareBackPress', stepBack);
    return () => subscription.remove();
  }, [inSheet, stepBack]));
  const [field, setField] = useState<'origin' | 'destination'>('destination');
  const [currentLocation] = useState(mockApi.getCurrentLocation);
  const [origin, setOrigin] = useState<Place>(currentLocation);
  const [destination, setDestination] = useState<Place>();
  const [query, setQuery] = useState('');
  const [searchOpen, setSearchOpen] = useState(false);
  const [saved, setSaved] = useState<Place[]>([]);
  const [mapChoices, setMapChoices] = useState<Place[]>([]);
  const [expanded, setExpanded] = useState(false);
  const [filter, setFilter] = useState<Filter>('All');
  const [pickup, setPickup] = useState(false);
  const [dropoff, setDropoff] = useState(false);
  const [minutes, setMinutes] = useState(15);
  const [mapIndex, setMapIndex] = useState(0);
  const morph = useMorph();
  const mapGesture = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 12,
    onPanResponderRelease: () => setMapIndex((value) => value + 1),
  }), []);

  useEffect(() => {
    let active = true;
    void mockApi.getSavedPlaces().then((value) => { if (active) setSaved(value); }, () => {});
    void mockApi.getSelectableMapPlaces().then((value) => { if (active) setMapChoices(value); }, () => {});
    return () => { active = false; };
  }, []);

  const searchResults = useQuery({
    queryKey: ['planning-places', query.trim()],
    queryFn: () => mockApi.searchPlaces(query.trim()),
    enabled: mode === 'search',
  });
  const places = searchResults.data ?? [];
  const loading = searchResults.isPending;
  const error = searchResults.isError;

  useEffect(() => {
    onExpandedChange?.(mode !== 'form');
  }, [mode, onExpandedChange]);

  function search(nextField: typeof field, nextQuery = '') {
    setField(nextField);
    setQuery(nextQuery);
    setSearchOpen(Boolean(nextQuery));
    setFilter('All');
    setExpanded(false);
    setMode('search');
  }

  function choose(place: Place, target = field) {
    confirmSelection();
    Keyboard.dismiss();
    if (target === 'origin') setOrigin(place);
    else setDestination(place);
    setMode('form');
  }

  function shortcut(label: SavedPlaceLabel, target: typeof field) {
    const place = saved.find((item) => item.id === label.toLowerCase());
    if (place) choose(place, target);
    else search(target, label);
  }

  const mapPlace = mapChoices[mapIndex % Math.max(1, mapChoices.length)];
  const matching = places.filter((place) => {
    if (filter === 'Stations') return stationPattern.test(place.name);
    if (filter === 'Addresses') return /\d/.test(place.name);
    if (filter === 'Places') return !stationPattern.test(place.name) && !/\d/.test(place.name);
    return true;
  });

  const SearchInput = nativeSheet ? SheetInput : TextInput;
  const FormScroll = nativeSheet ? SheetScroll : ScrollView;
  const searchMode = mode === 'search';
  const mapMode = mode === 'map';
  const showPreview = searchMode && !expanded;

  function openMap() {
    Keyboard.dismiss();
    setMapIndex(0);
    setMode('map');
  }

  return (
    <PlanningViewport neutral={mode !== 'form' || inSheet}>
      {mode === 'form' && !inSheet && <View pointerEvents="none" style={StyleSheet.absoluteFill}><RouteMapPreview /></View>}
      {mode === 'form' ? (!inSheet && <PlanningTop><BrandBadge /></PlanningTop>) : (
        <>
          {searchMode && !showPreview && (
            <BackButton style={{ top: top + 6, left: undefined, start: 24 }} onPress={stepBack} />
          )}
          {mapMode ? (
            <PlanningTop inline style={styles.pickerTop}>
              <Text accessibilityRole="header" style={styles.value}>Choose on map</Text>
            </PlanningTop>
          ) : <View style={{ height: top + (showPreview ? 0 : 49) }} />}
        </>
      )}
      {showPreview && (
        <Animated.View entering={morph.entering} exiting={morph.exiting} style={styles.searchMap}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}><RouteMapPreview /></View>
          <BackButton style={styles.mapBack} onPress={stepBack} />
        </Animated.View>
      )}
      {mapMode && (
        <Animated.View entering={morph.entering} exiting={morph.exiting} style={styles.mapCanvas} {...mapGesture.panHandlers}>
          <View pointerEvents="none" style={StyleSheet.absoluteFill}><RouteMapPreview pin /></View>
          <BackButton style={styles.mapBack} onPress={stepBack} />
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Select next preview location" style={styles.mapTarget} onPress={() => setMapIndex((value) => value + 1)}><Text style={styles.value}>⌖</Text></FeedbackPressable>
        </Animated.View>
      )}
      <Animated.View layout={morph.layout} style={[
        styles.sheet,
        (searchMode || (mode === 'form' && inSheet)) && styles.fillSheet,
        mode === 'form' && !inSheet && styles.standaloneForm,
        searchMode && styles.searchSheet,
        mapMode && styles.mapSheet,
      ]}>
        {mode === 'form' && !nativeSheet && <View style={styles.handle} />}
        {searchMode && (
          <View style={[styles.row, styles.searchActions]}>
            <FeedbackPressable accessibilityRole="button" onPress={openMap} style={styles.chip}><Text style={styles.value}>Choose on map</Text></FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" onPress={() => setExpanded((value) => !value)} style={styles.chip}>
              <Text style={styles.value}>{expanded ? 'Show map ↓' : 'Expand ↑'}</Text>
            </FeedbackPressable>
          </View>
        )}
        <FormScroll key={mode} keyboardShouldPersistTaps="handled" contentContainerStyle={[styles.content, searchMode && styles.searchContent, { paddingBottom: Math.max(bottom + 14, 24) }]}>
          {mode === 'form' ? <>
            <View style={styles.row}><Text accessibilityRole="header" style={styles.heading}>New ride</Text></View>
            <FeedbackPressable style={styles.field} accessibilityRole="button" onPress={() => search('origin')}>
              <Text style={styles.label}>FROM</Text>
              <View style={styles.originValue}>
                {origin.id === currentLocation.id && <Icon name="locate" size={17} color="#286444" />}
                <Text style={styles.value}>{origin.name}</Text>
              </View>
            </FeedbackPressable>
            <PrivateRideControl direction="to" enabled={pickup} onToggle={setPickup} timing={{ minutes, onChange: setMinutes }}>
              <SavedPlaceShortcuts field="origin" selectedId={origin.id} onSelect={(label) => shortcut(label, 'origin')} />
            </PrivateRideControl>
            <FeedbackPressable testID="new-ride-destination" style={styles.field} accessibilityRole="button" onPress={() => search('destination')}><Text style={styles.label}>TO</Text><Text style={styles.value}>{destination?.name ?? 'Where to?'}</Text></FeedbackPressable>
            <PrivateRideControl direction="from" enabled={dropoff} onToggle={setDropoff}>
              <SavedPlaceShortcuts field="destination" selectedId={destination?.id} onSelect={(label) => shortcut(label, 'destination')} />
            </PrivateRideControl>
            <PlanningButton
              label="Find routes  →"
              disabled={!destination}
              onPress={() => {
                if (!destination) return;
                router.push({ pathname: '/plan/results', params: { destinationId: destination.id, origin: origin.name, pickup: pickup ? String(minutes) : '', dropoff: dropoff ? '1' : '' } });
              }}
            />
          </> : null}
          {mode === 'search' ? <>
            <Animated.View layout={morph.layout} style={searchOpen ? styles.searchField : styles.searchTrigger}>
              {searchOpen ? (
                <>
                  <Icon name="search" size={19} color="#41564a" />
                  <SearchInput
                    autoFocus
                    accessibilityLabel={field === 'origin' ? 'Search for a starting point' : 'Search for a destination'}
                    placeholder={field === 'origin' ? 'Search for a starting point' : 'Search for a destination'}
                    placeholderTextColor="#59655c"
                    returnKeyType="search"
                    value={query}
                    onChangeText={setQuery}
                    style={styles.input}
                  />
                  {query ? (
                    <FeedbackPressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQuery('')} style={styles.clearSearch}>
                      <Text style={styles.close}>×</Text>
                    </FeedbackPressable>
                  ) : null}
                </>
              ) : (
                <FeedbackPressable accessibilityRole="button" style={styles.searchChip} onPress={() => setSearchOpen(true)}>
                  <Icon name="search" size={19} color="#41564a" />
                  <Text style={styles.value}>Search</Text>
                </FeedbackPressable>
              )}
            </Animated.View>
            {!query.trim() && <SavedPlaceShortcuts
              field={field}
              selectedId={field === 'origin' ? origin.id : destination?.id}
              onSelect={(label) => shortcut(label, field)}
              onCurrentLocation={field === 'origin' ? () => choose(currentLocation, 'origin') : undefined}
            />}
            <View style={styles.row}><Text accessibilityRole="header" style={styles.value}>{query.trim() ? (loading ? 'Searching…' : error ? 'Search unavailable' : `${matching.length} matching places`) : 'Suggested for you'}</Text></View>
            <View style={styles.filters}>{filters.map((item) => <FeedbackPressable key={item} accessibilityRole="button" accessibilityState={{ selected: filter === item }} onPress={() => setFilter(item)} style={[styles.chip, filter === item && styles.selected]}><Text style={filter === item ? styles.selectedText : styles.muted}>{item}</Text></FeedbackPressable>)}</View>
            {loading ? <ActivityIndicator color="#202020" /> : null}
            {error ? <Text style={styles.muted}>Change your search to try again.</Text> : null}
            {!loading && !error && !matching.length ? <Text style={styles.muted}>Try another destination or choose on the map.</Text> : null}
            {!loading && !error ? matching.map((place, index) => <FeedbackPressable key={place.id} accessibilityRole="button" onPress={() => choose(place)} style={[styles.result, index === 0 && styles.highlight]}><View style={styles.marker}><Text style={styles.selectedText}>{index + 1}</Text></View><View style={styles.resultBody}><Text style={styles.value}>{place.name}</Text><Text style={styles.muted}>{place.detail}</Text></View><Text style={styles.muted}>›</Text></FeedbackPressable>) : null}
          </> : null}
          {mode === 'map' ? <>
            <Text style={styles.label}>SELECTED LOCATION</Text>
            <Text style={styles.heading}>{mapPlace?.name ?? 'Select a location'}</Text>
            <Text style={styles.muted}>{mapPlace?.detail ?? 'Preview locations are unavailable.'}</Text>
            <Text style={styles.muted}>Swipe the map or tap the location control to browse sample destinations.</Text>
            <PlanningButton label="Go here" disabled={!mapPlace} onPress={() => { if (mapPlace) choose(mapPlace); }} />
          </> : null}
        </FormScroll>
      </Animated.View>
    </PlanningViewport>
  );
}

const styles = StyleSheet.create({
  pickerTop: { width: undefined, alignSelf: 'stretch', marginHorizontal: 16 },
  mapBack: { top: 10, left: undefined, start: 10 },
  sheet: { marginTop: 'auto', borderTopLeftRadius: 28, borderTopRightRadius: 28, backgroundColor: '#f9f9f9', paddingTop: 10 },
  fillSheet: { flex: 1, marginTop: 0, minHeight: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  standaloneForm: { maxHeight: '75%' },
  searchSheet: { paddingTop: 6 },
  searchContent: { paddingTop: 7 },
  searchActions: { paddingHorizontal: 18, paddingBottom: 2 },
  searchMap: { height: '26%', minHeight: 68, maxHeight: 205, marginTop: 6, marginHorizontal: 16, borderRadius: 16, overflow: 'hidden', backgroundColor: '#e3e8de' },
  mapCanvas: { flex: 1, minHeight: 0, marginTop: 6, overflow: 'hidden', backgroundColor: '#e3e8de' },
  mapSheet: { maxHeight: '48%', marginTop: 0, borderTopLeftRadius: 0, borderTopRightRadius: 0 },
  handle: { width: 38, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: '#bdbdbd' },
  content: { gap: 12, paddingTop: 12, paddingHorizontal: 18 },
  row: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 10 },
  heading: { fontSize: 26, fontWeight: '800', color: '#202020' },
  close: { fontSize: 30, color: '#202020' },
  field: { borderRadius: 14, backgroundColor: '#ececec', padding: 12, gap: 5 },
  label: { fontSize: 11, fontWeight: '700', color: '#626262' },
  value: { fontSize: 15, fontWeight: '700', color: '#202020' },
  input: { flex: 1, minHeight: 45, color: '#202020', fontSize: 16 },
  searchTrigger: { alignSelf: 'flex-start' },
  searchChip: { flexDirection: 'row', alignItems: 'center', gap: 8, minHeight: 44, paddingHorizontal: 14, borderRadius: 22, backgroundColor: '#edf0ec' },
  searchField: { flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, borderRadius: 14, borderWidth: 1, borderColor: '#aab8ad', backgroundColor: '#fff' },
  clearSearch: { minWidth: 40, minHeight: 44, alignItems: 'center', justifyContent: 'center' },
  muted: { fontSize: 13, color: '#606560' },
  chip: { borderRadius: 22, paddingHorizontal: 10, minHeight: 36, alignItems: 'center', justifyContent: 'center', backgroundColor: '#eaeaea' },
  filters: { flexDirection: 'row', flexWrap: 'wrap', gap: 6 },
  selected: { backgroundColor: '#202020' },
  selectedText: { color: '#fff' },
  result: { flexDirection: 'row', alignItems: 'center', gap: 10, padding: 10, borderRadius: 13 },
  highlight: { backgroundColor: '#e9ede8' },
  marker: { backgroundColor: '#202020', width: 26, height: 26, borderRadius: 13, alignItems: 'center', justifyContent: 'center' },
  originValue: { flexDirection: 'row', alignItems: 'center', gap: 7 },
  resultBody: { flex: 1, gap: 3 },
  mapTarget: { position: 'absolute', top: '47%', right: 20, borderRadius: 24, backgroundColor: '#fff', width: 48, height: 48, alignItems: 'center', justifyContent: 'center', zIndex: 1 },
});
