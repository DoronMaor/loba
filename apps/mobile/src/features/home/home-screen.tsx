import { typeSize, typeWeight } from '@/theme/typography';
import { colors } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { playHaptic } from '@/components/selection-feedback';
import { router, useFocusEffect, useIsFocused, useLocalSearchParams } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { restoreMapFocus } from './restore-map-focus';
import { AppState, type HostInstance, Linking, Platform, StatusBar, StyleSheet, useColorScheme, useWindowDimensions, View, Text as SystemText } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';

import { Splash } from '@/animations/splash/splash';
import { useReducedMotion } from '@/animations/motion-preferences';
import { useMorph } from '@/animations/use-morph';
import { JourneyPlan } from '@/features/journey/journey-plan';
import { journeyMap, rideIcon } from '@/features/journey/ride-guidance';
import { useHomeTransit } from './use-home-transit';
import { BrandBadge } from '@/components/brand/wordmark';
import { transportLabels, type TransportMode } from '@/api/transport-mode';
import { Icon } from '@/components/icon';
import { NewRideSheet } from '@/features/planning/new-ride-sheet';
import { israelCenter, israelZoom } from './initial-camera';
import { HomeNavigation } from './map-navigation';
import { HomeMap } from './home-map';
import { openFreeMapCenter, openFreeMapZoom } from './open-free-map-config';
import { StopPreview } from './stop-preview';
import { useDeviceLocation, useLocationIntent, useLocationStatus } from './use-device-location';
import { useActiveJourney } from '@/features/journey/active-journey-context';


const actions = {
  Search: '/search',
  Profile: '/profile',
} as const;

type Action = keyof typeof actions;

let didPlaySplash = false;

function projectMapPoint([longitude, latitude]: [number, number]) {
  const worldSize = 512 * 2 ** openFreeMapZoom;
  const radians = Math.max(-85, Math.min(85, latitude)) * Math.PI / 180;
  return {
    x: longitude * worldSize / 360,
    y: -Math.asinh(Math.tan(radians)) * worldSize / (2 * Math.PI),
  };
}

const sampleMapPoint = projectMapPoint(openFreeMapCenter);

export function HomeScreen() {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const activeJourney = useActiveJourney();
  const [showSplash, setShowSplash] = useState(() => !didPlaySplash && !activeJourney.journey && !activeJourney.arrival);
  const { newRide } = useLocalSearchParams<{newRide?: string}>();
  const [rideSheetUsed, setRideSheetUsed] = useState(false);
  const [rideSheetOpen, setRideSheetOpen] = useState(false);
  const [confirmEndRide, setConfirmEndRide] = useState(false);
  const { journey, routeLine, status, feedStatus } = activeJourney;
  const activeStep = journey?.steps[activeJourney.currentStepIndex];
  const alert = status === 'disrupted' ? journey?.scenario.disruptions[activeJourney.disruptionIndex] : undefined;
  const location = useDeviceLocation(true);
  const {status: locationStatus, retry: retryLocation, cameraHint} = useLocationStatus();
  // Keep feeding the live marker after a pan, without moving the rider's camera.
  const [exploredFrom, setExploredFrom] = useState<[number, number]>();
  const [exploringRide,setExploringRide] = useState(false);
  const explore = useCallback(() => {
    if (journey) { setExploringRide(true); return; }
    if (location) setExploredFrom(previous => previous ?? location);
  }, [journey, location]);
  const { arrival, dismissArrival } = activeJourney;
  useEffect(() => { if (!location) setExploredFrom(undefined); }, [location]);
  const mapPoint = location && projectMapPoint(location);
  const sampleOffsetX = mapPoint ? sampleMapPoint.x - mapPoint.x : Infinity;
  const sampleOffsetY = mapPoint ? sampleMapPoint.y - mapPoint.y : Infinity;
  const sampleAreaVisible = Math.abs(sampleOffsetX) < width && Math.abs(sampleOffsetY) < height;
  const newRideOpener = useRef<number | HostInstance | null>(null);
  useEffect(() => () => { newRideOpener.current = null; }, []);
  const dismissNewRide = useCallback(() => {
    setRideSheetOpen(false);
    restoreMapFocus(() => newRideOpener.current);
  }, []);
  const closeRideSheet = useCallback(() => setRideSheetOpen(false), []);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const dark = useColorScheme() === 'dark';
  const glass = dark ? styles.glassDark : styles.glassLight;
  const labelColor = dark ? colors.white : colors.ink;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [stationMode, setStationMode] = useState<TransportMode>();
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const {nearby, preview: selectedStop, failed, retry} = useHomeTransit(!journey && sampleAreaVisible, selectedStopId);
  const visibleStations = useMemo(() => nearby?.stations.filter(stop =>
    !stationMode || (stop.stationMode ?? 'bus') === stationMode), [nearby, stationMode]);
  const finishSplash = useCallback(() => {
    didPlaySplash = true;
    setShowSplash(false);
  }, []);
  const top = insets.top + 18;
  const bottom = insets.bottom + 23;
  const screenWidth = width;

  const reducedMotion = useReducedMotion();
  const [preview, setPreview] = useState<number>();
  const resumedFromMap = useRef(false);
  const [returnKey, setReturnKey] = useState(0);
  // Leave the measured, visible pager alone throughout the outgoing stack transition.
  useFocusEffect(useCallback(() => {
    if (!resumedFromMap.current) return;
    resumedFromMap.current = false;
    setConfirmEndRide(false);
    setPreview(undefined);
    setReturnKey(value => value + 1);
  }, []));
  const browse = useCallback((index: number) => {
    setExploringRide(false);
    setConfirmEndRide(false);
    setPreview(index);
  }, []);
  const [cardHeight, setCardHeight] = useState(83);
  const mapTop = top + cardHeight;
  const mapBottom = bottom + (bottomBarHeight || 132) + 48;
  // Keep Android's GL backing texture screen-sized across starting/ending a
  // trip. Camera padding frames the itinerary between controls without resizing GL.
  const hasJourney = !!journey;
  const contentInset = useMemo(() => {
    if (Platform.OS !== 'android' || !hasJourney) return {top:0,bottom:0,left:0,right:0};
    const offset=Math.max(-height*0.7, Math.min(height*0.7,mapTop-mapBottom));
    return {top:Math.max(0,offset), bottom:Math.max(0,-offset),left:0,right:0};
  },[hasJourney,mapTop,mapBottom,height]);
  const browsing = preview !== undefined && preview !== activeJourney.currentStepIndex && !alert;
  const guidance = useMemo(() => journey && activeStep ? journeyMap(
    journey.steps, activeJourney.currentStepIndex, journey.trip.origin, routeLine,
    feedStatus, screenWidth, height - mapTop - mapBottom, alert ? undefined : preview,
  ) : undefined, [journey, activeStep, activeJourney.currentStepIndex, routeLine, feedStatus, screenWidth, height, mapTop, mapBottom, preview, alert]);


  const approximate = locationStatus === 'approximate';
  const savedCenter = locationStatus === 'denied' ? null : cameraHint;
  const resolvedCenter = guidance?.center ?? (location ? exploredFrom ?? location :
    savedCenter === undefined ? undefined : savedCenter ?? israelCenter);
  const overview = !guidance && !location && !savedCenter;
  const rideMeta = feedStatus === 'scheduled' ? 'Scheduled only' : feedStatus === 'stale' ? 'Stale feed' : 'Simulated tracking';

  function open(action: Action) {
    setConfirmEndRide(false);
    setSelectedStopId(undefined);
    if (resolvedCenter) navigationCamera.current = {center: resolvedCenter, zoom: resolvedZoom, approximate, location};
    router.push(actions[action]);
  }

  const [recenterKey, setRecenterKey] = useState(0);
  const morph = useMorph();
  const hasActiveRide = journey !== undefined;
  const requestPreciseLocation = useLocationIntent(hasActiveRide);
  const focused = useIsFocused();
  const showRideSheet = rideSheetOpen && !hasActiveRide && !arrival;
  const resolvedZoom = guidance?.zoom ?? (overview ? israelZoom(screenWidth * 0.85, Math.max(height * 0.45, height - 2 * (insets.bottom + 150))) : approximate ? 11 : undefined);
  // The Home route owns the renderer, not the location subscription. Keep the
  // mounted map through Results even though off-route GPS releases its fix.
  const navigationCamera = useRef<{center: [number, number]; zoom?: number; approximate: boolean; location?: [number, number]} | undefined>(undefined);
  const [backdrop, setBackdrop] = useState<{center:[number, number]; zoom?:number; approximate:boolean; location?: [number, number]} | undefined>(undefined);
  useLayoutEffect(() => {
    if (locationStatus === 'denied' || (approximate && backdrop && !backdrop.approximate) || hasActiveRide || (!showRideSheet && focused && resolvedCenter)) {
      if (backdrop) setBackdrop(undefined);
    } else if (showRideSheet && !backdrop && resolvedCenter && (!AppState.currentState || AppState.currentState === 'active')) {
      setBackdrop({center:resolvedCenter, zoom:resolvedZoom, approximate});
    }
  }, [locationStatus, approximate, hasActiveRide, showRideSheet, focused, backdrop, resolvedCenter, resolvedZoom]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') { setBackdrop(undefined); navigationCamera.current = undefined; } });
    return () => sub.remove();
  }, []);
  const held = locationStatus !== 'denied' && !hasActiveRide && (!approximate || backdrop?.approximate) ? backdrop : undefined;
  const frozen = (!focused || !resolvedCenter) && locationStatus !== 'denied' && (!approximate || navigationCamera.current?.approximate)
    ? navigationCamera.current : undefined;
  const cameraCenter = frozen?.center ?? resolvedCenter ?? held?.center;
  const beginRide = useCallback((event?: Parameters<NonNullable<React.ComponentProps<typeof FeedbackPressable>['onPress']>>[0]) => {
    newRideOpener.current = event?.currentTarget ?? null;
    setSelectedStopId(undefined);
    setRideSheetUsed(true);
    setRideSheetOpen(true);
    setFiltersOpen(false);
    playHaptic('light');
  }, []);
  useEffect(() => {
    if (!focused || newRide !== '1') return;
    router.setParams({newRide: undefined});
    beginRide();
  }, [beginRide, focused, newRide]);

  useEffect(() => {
    if (hasActiveRide || arrival) {
      closeRideSheet();
      setSelectedStopId(undefined);
    }
    if (!hasActiveRide) { setConfirmEndRide(false); setExploringRide(false); }
    if (!hasActiveRide || alert) setPreview(undefined);
  }, [hasActiveRide, arrival, closeRideSheet, alert]);

  function resumeRide() {
    if (resumedFromMap.current) return;

    resumedFromMap.current = true;
    activeJourney.setMode(status === 'disrupted' ? 'updates' : 'zen');
    router.push('/journey');
  }

  function recenter() {
    setExploringRide(false);
    if (!journey) requestPreciseLocation();
    if (!journey && !location) {
      if (locationStatus === 'denied') void Linking.openSettings().catch(retryLocation);
      else retryLocation();
      return;
    }
    setExploredFrom(undefined);
    setConfirmEndRide(false);
    setPreview(browsing ? activeJourney.currentStepIndex : undefined);
    setRecenterKey((n) => n + 1);
  }

  const handleSelectStop = useCallback((id: string) => {

    setSelectedStopId((previous) => previous === id ? undefined : id);
  }, []);
  const handleMapPress = useCallback(() => {
    setConfirmEndRide(false);
    setSelectedStopId(undefined);
  }, []);

  return (
    <View style={[styles.screen, { width: screenWidth }]}>
      <StatusBar barStyle={showSplash || dark ? 'light-content' : 'dark-content'} />
      <View style={styles.content} pointerEvents={showRideSheet || !focused ? 'none' : 'auto'} importantForAccessibility={showSplash || showRideSheet || !focused ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={showSplash || showRideSheet || !focused}>
        <View style={StyleSheet.absoluteFill}>
          <View style={Platform.OS === 'android' ? StyleSheet.absoluteFill : [styles.map, journey && { top: -68 - Math.max(0, mapBottom - mapTop), bottom: -68 - Math.max(0, mapTop - mapBottom) }]}>
            {cameraCenter ? <HomeMap
              key={locationStatus === 'denied' ? 'public' : approximate ? 'approximate' : 'home'}
              paused={showRideSheet || !focused}
              center={cameraCenter}
              contentInset={Platform.OS === 'android' ? contentInset : undefined}
              onExplore={explore}
              zoom={frozen ? frozen.zoom : resolvedCenter ? resolvedZoom : held?.zoom}
              plainFallback={!guidance}
              cameraMode={guidance ? (exploringRide ? 'explore' : undefined) : exploredFrom ? 'explore' : location ? 'follow' : undefined}
              animateCamera={!!guidance && reducedMotion === false}
              route={guidance?.route}
              attribution={false}
              stops={guidance?.markers ?? visibleStations}
              selectedStopId={selectedStopId}
              onSelectStop={hasActiveRide ? undefined : handleSelectStop}
              userLocation={approximate ? undefined : !focused ? frozen?.location : location}
              showHeading={focused}
              onPress={handleMapPress}
              recenterKey={recenterKey}
            /> : <View style={[StyleSheet.absoluteFill, {backgroundColor: colors.mapBg}]} />}
          </View>
        </View>

        <View pointerEvents="box-none" style={[styles.attribution, { bottom: insets.bottom + 4, end: 12 + insets.right }]}>
          {approximate && <Text style={styles.credit}>Approximate location</Text>}
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap</Text>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://openmaptiles.org/')}>© OpenMapTiles</Text>
        </View>

        {!hasActiveRide && (
          <View pointerEvents="box-none" style={[styles.topBar, { top, left: 15 + insets.left, right: 15 + insets.right }]}>
            <View pointerEvents="none"><BrandBadge style={[styles.brand, showSplash && styles.hidden]} /></View>
            <View style={styles.filterGroup}>
              <FeedbackPressable accessibilityRole="button" accessibilityLabel="Station filters"
                accessibilityHint={stationMode ? transportLabels[stationMode] : 'All stations'}
                accessibilityState={{expanded: filtersOpen}} onPress={() => {
                  playHaptic('selection');
                  setFiltersOpen(value => !value);
                }} style={[styles.round, glass]}>
                <Icon name={stationMode ?? 'layers'} size={21} color={labelColor} />
              </FeedbackPressable>
              {filtersOpen && <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.filterMenu, glass]}>
                {([undefined, 'bus', 'train', 'lightRail'] as const).map(mode => (
                  <FeedbackPressable key={mode ?? 'all'} accessibilityRole="button"
                    accessibilityState={{selected: mode === stationMode}} style={styles.filterOption} onPress={() => {
                      playHaptic('selection');
                      setStationMode(mode);
                      setSelectedStopId(undefined);
                      setFiltersOpen(false);
                    }}>
                    <SystemText style={{color: labelColor, fontSize: 15}}>{mode ? transportLabels[mode] : 'All stations'}</SystemText>
                    {mode === stationMode && <Icon name="check" size={16} color={dark ? colors.brandGreen : colors.ink} />}
                  </FeedbackPressable>
                ))}
              </Animated.View>}
            </View>
          </View>
        )}

        {journey && guidance && !showSplash && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.activeRideBannerWrap, { top, maxHeight: height - top - mapBottom - 12, left: 15 + insets.left, right: 15 + insets.right }]}>
            {alert ? (
              <FeedbackPressable accessibilityRole="button" onPress={resumeRide} style={styles.activeRideBanner}>
                <Icon name={alert.rerouteLine ? 'swap' : 'bus'} size={24} color={alert.color} />
                <View style={styles.activeRideCopy}>
                  <Text style={styles.activeRideTitle} accessibilityLiveRegion="polite">{alert.action}</Text>
                  <Text style={styles.activeRideSub}>{alert.detail}</Text>
                  <Text style={styles.activeRideMeta}>{activeJourney.remainingMinutes} min left</Text>
                </View>
                <Text style={styles.activeRideChevron}>›</Text>
              </FeedbackPressable>
            ) : (
              <JourneyPlan returnKey={returnKey} recenterKey={recenterKey} steps={journey.steps} currentStepIndex={activeJourney.currentStepIndex}
                busLine={routeLine} remainingMinutes={activeJourney.remainingMinutes} onHeight={setCardHeight} onBrowse={browse} />
            )}
          </Animated.View>
        )}

        {hasActiveRide && !showSplash && (
          <View pointerEvents="none" style={[styles.feedBadge, { bottom: mapBottom - 28, start: 15 + insets.left }]}>
            <View style={[styles.feedDot, feedStatus !== 'live' && styles.warningDot]} />
            <Text accessibilityLiveRegion="polite" style={styles.feedText}>{rideMeta}</Text>
          </View>
        )}
        {!hasActiveRide && (nearby?.source === 'sample' || failed) && !selectedStop && (
          <View pointerEvents={failed ? 'auto' : 'none'} style={[styles.feedBadge, { top: top + 55, start: 15 + insets.left }]}>
             {failed ? <Text accessibilityRole="button" onPress={() => void retry()} style={styles.feedText}>Station data unavailable · Retry</Text> :
              <Text style={styles.feedText}>Sample stations</Text>}
          </View>
        )}
        {!selectedStop && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.recenter, { right: 15 + insets.right, bottom: hasActiveRide ? mapBottom - 38 : bottom + (bottomBarHeight || 68) + 18 }]}>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={browsing ? 'Back to current step' : hasActiveRide ? 'Show whole route' : location ? 'Center on your location' : locationStatus === 'denied' ? 'Enable location' : 'Center map'} accessibilityHint={!location && !hasActiveRide ? (locationStatus === 'denied' ? 'Manage location access for Loba.' : 'Try getting your current location again.') : undefined} onPress={recenter} style={[styles.round, glass, browsing && styles.follow]}>
              <Icon name="locate" size={22} color={browsing ? colors.white : labelColor} />
            </FeedbackPressable>
          </Animated.View>
        )}
        {selectedStop && bottomBarHeight > 0 && (
          <Animated.View pointerEvents="box-none" entering={morph.entering} exiting={morph.exiting} style={[styles.previewPosition, { bottom: bottom + bottomBarHeight + 24 }]}>
            <StopPreview
              key={selectedStop.id}
              stop={selectedStop}
              onOpen={() => {
                router.push({ pathname: '/station/[id]', params: { id: selectedStop.id } });
              }}
            />
          </Animated.View>
        )}
        <HomeNavigation visible={!hasActiveRide && !arrival && !showSplash && !showRideSheet} onHeight={setBottomBarHeight}
          onDestination={destination => open(destination === 'profile' ? 'Profile' : 'Search')} onNewRide={beginRide} />
        {(hasActiveRide || arrival) && <View
          pointerEvents="box-none"
          onLayout={({ nativeEvent }) => setBottomBarHeight(nativeEvent.layout.height)}
          style={[styles.bottomBar, glass, { bottom, maxWidth: Math.min(420, width - insets.left - insets.right - 32) }]}
        >
            <FeedbackPressable
              accessibilityRole="button"
              accessibilityLabel={hasActiveRide && confirmEndRide ? 'Are you sure? End ride' : undefined}
              onPress={hasActiveRide ? () => {
                if (!confirmEndRide) {
                  playHaptic('warning');
                  setConfirmEndRide(true);
                  return;
                }
                setConfirmEndRide(false);
                activeJourney.endJourney();
              } : () => { playHaptic('selection'); open('Profile'); }}
              style={[styles.action, hasActiveRide && styles.rideSideAction]}
            >
              <View style={[styles.secondary, hasActiveRide && styles.endRideCircle, hasActiveRide && confirmEndRide && styles.confirmEndCircle]}>
                <Icon name={hasActiveRide ? 'stop' : 'profile'} size={22} color={hasActiveRide ? confirmEndRide ? colors.surface : colors.danger : labelColor} />
              </View>
              <SystemText style={[styles.actionLabel, {color: labelColor}, hasActiveRide && confirmEndRide && styles.confirmEndLabel]}>
                {hasActiveRide ? confirmEndRide ? 'Are you sure?' : 'End ride' : 'Profile'}
              </SystemText>
            </FeedbackPressable>
            <FeedbackPressable testID={hasActiveRide ? 'home-active-ride' : 'home-new-ride'} accessibilityRole="button"
              accessibilityLabel={arrival ? `Arrived at ${arrival.destination}. New ride` : undefined}
              accessibilityLiveRegion="polite"
              onPress={hasActiveRide ? resumeRide : event => {
              newRideOpener.current = event?.currentTarget ?? null;
              if (arrival) dismissArrival();
              setSelectedStopId(undefined);
              setRideSheetUsed(true);
              setRideSheetOpen(true);
              setFiltersOpen(false);
              playHaptic('light');
            }} style={[styles.primary, hasActiveRide && styles.activePrimary]}>
              <Icon name={arrival ? 'check' : activeStep && journey ? (alert ? (alert.rerouteLine ? 'swap' : 'bus') : rideIcon(activeStep)) : 'plus'}
                size={21} strokeWidth={2.1} color={hasActiveRide ? alert?.color ?? colors.brandGreen : colors.ink} />
              <SystemText style={[styles.primaryLabel, hasActiveRide && {color: colors.white}]}>
                {arrival ? 'Arrived' : hasActiveRide ? 'Active ride' : 'New ride'}
              </SystemText>
              {hasActiveRide && journey && (
                <View pointerEvents="none" style={styles.rideProgress}>
                  <View style={[styles.rideProgressFill, {
                    width: `${Math.min(1, activeJourney.currentStepIndex / Math.max(1, journey.steps.length - 1)) * 100}%`,
                  }]} />
                </View>
              )}
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" onPress={() => { playHaptic('selection'); open('Search'); }} style={styles.action}>
              <Icon name="search" size={22} color={labelColor} />
              <SystemText style={[styles.actionLabel, {color: labelColor}]}>Search</SystemText>
            </FeedbackPressable>
        </View>}
      </View>

      {!showSplash && rideSheetUsed && <NewRideSheet open={showRideSheet} height={height} onDismiss={dismissNewRide} />}
      {showSplash && <Splash width={screenWidth} height={height} top={top} onFinish={finishSplash} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  content: { flex: 1, overflow: 'hidden' },
  map: { position: 'absolute', top: -68, bottom: -68, right: -68, left: -68 },
  topBar: { position: 'absolute', zIndex: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassLight: { backgroundColor: 'rgba(255,255,255,0.92)', borderColor: 'rgba(255,255,255,0.96)' },
  glassDark: { backgroundColor: 'rgba(28,30,30,0.93)', borderColor: 'rgba(255,255,255,0.22)' },
  brand: { boxShadow: `0px 6px 16px ${colors.shadowLight}` },
  hidden: { opacity: 0 },
  round: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: '0px 3px 12px rgba(0,0,0,0.12)' },
  filterGroup: { alignItems: 'flex-end', zIndex: 4 },
  filterMenu: { position: 'absolute', top: 52, end: 0, minWidth: 156, borderRadius: 18, borderWidth: 1, padding: 5, boxShadow: '0px 4px 14px rgba(0,0,0,0.15)' },
  filterOption: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  feedBadge: { position: 'absolute', maxWidth: '67%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.surface, borderRadius: 14, boxShadow: `0px 2px 8px ${colors.shadowLight}` },
  feedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  warningDot: { backgroundColor: colors.warning },
  feedText: { flexShrink: 1, fontSize: typeSize.hint, fontWeight: typeWeight.semibold, color: colors.ink },
  follow: { backgroundColor: colors.ink },
  recenter: { position: 'absolute' },
  previewPosition: { position: 'absolute', left: 0, right: 0 },
  bottomBar: { position: 'absolute', alignSelf: 'center', width: '100%', borderWidth: 1, borderRadius: 34, padding: 5, gap: 4,
    flexDirection: 'row', alignItems: 'center', boxShadow: '0px 5px 18px rgba(0,0,0,0.15)' },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 50, minWidth: 44, gap: 2 },
  secondary: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, minWidth: 28, minHeight: 24 },
  primary: { flex: 1.5, minWidth: 44, minHeight: 54, paddingHorizontal: 8, borderRadius: 28, backgroundColor: colors.brandGreen,
    flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  activePrimary: { backgroundColor: colors.dark },
  rideProgress: { position: 'absolute', bottom: 6, start: 16, end: 16, height: 2, borderRadius: 1, backgroundColor: 'rgba(255,255,255,0.24)' },
  rideProgressFill: { height: 2, borderRadius: 1, backgroundColor: colors.brandGreen },
  primaryLabel: { flexShrink: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink },
  endRideCircle: { backgroundColor: colors.dangerSoft },
  rideSideAction: { flex: 1 },
  confirmEndCircle: { backgroundColor: colors.danger },
  confirmEndLabel: { color: colors.danger },
  actionLabel: { textAlign: 'center', fontSize: 12, fontWeight: '600' },
  stop: { position: 'absolute', width: 25, height: 25, marginLeft: -12.5, marginTop: -12.5, justifyContent: 'center', alignItems: 'center' },
  stopSelected: { backgroundColor: colors.accentSoft, borderRadius: 15, boxShadow: `0px 0px 0px 4px ${colors.halo}` },
  attribution: { position: 'absolute', maxWidth: '95%', flexWrap: 'wrap', flexDirection: 'row', gap: 6, paddingHorizontal: 5, borderRadius: 5, backgroundColor: colors.surface },
  credit: { color: colors.dark, fontSize: typeSize.micro, fontWeight: typeWeight.medium },
  activeRideBannerWrap: { position: 'absolute', zIndex: 4 },
  activeRideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: colors.dark,
    borderWidth: 1,
    borderColor: colors.ink,
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    boxShadow: `0px 6px 18px ${colors.shadow}`,
  },
  activeRideCopy: { flex: 1, gap: 1 },
  activeRideMeta: { fontSize: typeSize.hint, color: colors.onDarkMuted, marginTop: 3 },
  activeRideTitle: { color: colors.surface, fontSize: typeSize.description, fontWeight: typeWeight.bold },
  activeRideSub: { color: colors.accentBright, fontSize: typeSize.hint, fontWeight: typeWeight.semibold },
  activeRideChevron: { color: colors.accentBright, fontSize: typeSize.headingLarge, fontWeight: typeWeight.semibold },
});
