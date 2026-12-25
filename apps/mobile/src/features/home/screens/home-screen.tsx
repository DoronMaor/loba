import { interfaceIsRTL, message, useLanguage } from '@/i18n/interface-locale';
import { typeSize, typeWeight } from '@/theme/typography';
import { atlas, colors, radii, spacing } from '@/theme/index';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { playHaptic } from '@/components/ui/selection-feedback';
import { router, useIsFocused, useLocalSearchParams } from 'expo-router';
import { startTransition, useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { restoreMapFocus } from '../lib/restore-map-focus';
import { Alert, AppState, type HostInstance, Linking, Platform, Pressable, StatusBar, StyleSheet, Switch, useWindowDimensions, View, Text as SystemText } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { Splash } from '@/animations/splash/splash';
import { useReducedMotion } from '@/animations/motion-preferences';
import { useMorph } from '@/animations/use-morph';
import { FoldRideAlert } from '@/features/journey/components/fold-ride-alert';
import { JourneyPlan } from '@/features/journey/components/journey-plan';
import { journeyMap, rideIcon } from '@/features/journey/lib/ride-guidance';
import { useHomeTransit } from '../hooks/use-home-transit';
import { useMapSuspended } from '../hooks/use-map-suspended';
import { BrandBadge } from '@/components/brand/wordmark';
import { modeName } from '@/i18n/transport-copy';
import { type TransportMode } from '@/services/transit/transport-mode';
import { Icon } from '@/components/icons/icon';
import { NewRideSheet } from '@/features/planning/components/new-ride-sheet';
import { israelCenter, israelZoom } from '../lib/initial-camera';
import { homeMapDefaults as tuning, homeStationPrefetchZoom } from '../lib/home-map-tuning';
import { HomeNavigation, NavigationHighlight, RideDetailsChevron, RideNavigation, useNavigationWidths } from '../components/map-navigation';
import { HomeMap } from '../components/home-map';
import { MapOrientationButton, useMapOrientation } from '../components/map-orientation-button';
import type { StopBounds } from '@/services/api/backend-client';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { savedPlacesQuery } from '@/services/places/saved-places-query';
import { savedPlaceSlots } from '@/services/places/saved-place-store';
import { savedLabel } from '@/features/planning/lib/planning-labels';
import { validPoint } from '@/lib/geo/geo-point';
import type { MapStop } from '../lib/open-free-map-config';
import { StopPreview } from '../components/stop-preview';
import { useDeviceLocation, useLocationIntent, useLocationStatus } from '../hooks/use-device-location';
import { useActiveJourney } from '@/features/journey/hooks/active-journey-context';


const actions = {
  Search: '/search',
  Profile: '/profile',
} as const;

type Action = keyof typeof actions;

let didPlaySplash = false;

export function HomeScreen() {
  const language = useLanguage();
  const { barWidth, sideWidth, primaryWidth } = useNavigationWidths();
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const activeJourney = useActiveJourney();
  const [showSplash, setShowSplash] = useState(() => !didPlaySplash && !activeJourney.journey && !activeJourney.arrival);
  const { newRide } = useLocalSearchParams<{newRide?: string}>();
  const [rideSheetUsed, setRideSheetUsed] = useState(false);
  const [rideSheetOpen, setRideSheetOpen] = useState(false);
  const {data: savedPlaces} = useQuery(savedPlacesQuery);
  const [itineraryExpanded, setItineraryExpanded] = useState(false);
  const [rideDetailsHeight, setRideDetailsHeight] = useState(0);
  const [simToolsOpen, setSimToolsOpen] = useState(false);
  const { journey, routeLine, status, feedStatus } = activeJourney;
  const activeStep = journey?.steps[activeJourney.currentStepIndex];
  const alert = status === 'disrupted' ? journey?.scenario.disruptions[activeJourney.disruptionIndex] : undefined;
  const location = useDeviceLocation(true);
  const {status: locationStatus, retry: retryLocation, cameraHint} = useLocationStatus();
  // Keep feeding the live marker after a pan, without moving the rider's camera.
  const [exploredFrom, setExploredFrom] = useState<[number, number]>();
  const [exploringRide,setExploringRide] = useState(false);
  const explore = useCallback(() => {
    setFiltersOpen(false);
    if (journey) { setExploringRide(true); return; }
    if (location) setExploredFrom(previous => previous ?? location);
  }, [journey, location]);
  const { arrival, dismissArrival } = activeJourney;
  useEffect(() => { if (!location) setExploredFrom(undefined); }, [location]);
  const newRideOpener = useRef<number | HostInstance | null>(null);
  useEffect(() => () => { newRideOpener.current = null; }, []);
  const dismissNewRide = useCallback(() => {
    setRideSheetOpen(false);
    restoreMapFocus(() => newRideOpener.current);
  }, []);
  const closeRideSheet = useCallback(() => setRideSheetOpen(false), []);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const glass = styles.glassLight;
  const labelColor = colors.ink;
  const [filtersOpen, setFiltersOpen] = useState(false);
  const [stationMode, setStationMode] = useState<TransportMode>();
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const finishSplash = useCallback(() => {
    didPlaySplash = true;
    setShowSplash(false);
  }, []);
  const top = insets.top + 18;
  const bottom = Math.max(insets.bottom + 8, 16);
  const startInset = interfaceIsRTL() ? (insets.right ?? 0) : (insets.left ?? 0);
  const endInset = interfaceIsRTL() ? (insets.left ?? 0) : (insets.right ?? 0);
  const screenWidth = width;

  const reducedMotion = useReducedMotion();
  const [preview, setPreview] = useState<number>();
  const browse = useCallback((index: number) => {
    setExploringRide(false);
    setSimToolsOpen(false);
    setPreview(index);
  }, []);
  const [cardHeight, setCardHeight] = useState(83);
  const dockTopOffset = bottom + (bottomBarHeight || 68) + 8;
  const mapTop = top + (journey ? rideDetailsHeight : cardHeight);
  const mapBottom = dockTopOffset + (journey ? cardHeight : 48);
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
  const focused = useIsFocused();
  const [recenterKey, setRecenterKey] = useState(0);
  const orientation = useMapOrientation();
  const viewportScope = locationStatus === 'denied' ? 'public' : approximate ? 'approximate' : 'home';
  const [viewport, setViewport] = useState<{bounds: StopBounds; zoom: number; center: [number, number]; scope: typeof viewportScope}>();
  const [preservedScope, setPreservedScope] = useState<typeof viewportScope>();
  const onViewportSettled = useCallback((bounds: StopBounds, zoom: number, center: [number, number]) => {
    setViewport({bounds, zoom, center, scope: viewportScope});
  }, [viewportScope]);
  const currentViewport = viewport?.scope === viewportScope ? viewport : undefined;
  useLayoutEffect(() => {
    if (!focused && !journey && currentViewport) setPreservedScope(currentViewport.scope);
    else if (preservedScope && preservedScope !== viewportScope) setPreservedScope(undefined);
  }, [focused, journey, currentViewport, preservedScope, viewportScope]);
  const retainedViewport = !journey && (preservedScope === viewportScope || (!location && recenterKey > 0)) ? currentViewport : undefined;
  const savedCenter = locationStatus === 'denied' ? null : cameraHint;
  const resolvedCenter = guidance?.center ?? retainedViewport?.center ?? (location ? exploredFrom ?? location :
    savedCenter === undefined ? undefined : savedCenter ?? israelCenter);
  const overview = !guidance && !location && !savedCenter;
  const rideMeta = feedStatus === 'scheduled' ? message('scheduledOnly') : feedStatus === 'stale' ? message('staleFeed') : activeJourney.source==='server' && feedStatus==='live' ? message('liveServiceFeed') : message('simulatedTracking');

  function open(action: Action) {
    if (resolvedCenter) navigationCamera.current = {center: resolvedCenter, zoom: resolvedZoom, approximate, location};
    router.push(actions[action]);
    if (filtersOpen || selectedStopId !== undefined) {
      startTransition(() => {
        setFiltersOpen(false);
        setSelectedStopId(undefined);
      });
    }
  }

  const morph = useMorph();
  const hasActiveRide = journey !== undefined;
  const requestPreciseLocation = useLocationIntent(hasActiveRide);
  const showRideSheet = rideSheetOpen && !hasActiveRide && !arrival;
  const stationLoadingPaused = useMapSuspended(!focused || showRideSheet);
  const queryClient = useQueryClient();
  const {nearby, preview: selectedStop, station, failed, retry} = useHomeTransit(
    !journey ? currentViewport : undefined, selectedStopId, !stationLoadingPaused, focused,
  );
  const savedPins = useMemo(() => savedPlaceSlots.flatMap((slot): MapStop[] => {
    const coordinates = savedPlaces?.[slot]?.coordinates;
    if (!validPoint(coordinates)) return [];
    const label = savedLabel(slot);
    return [{id: 'saved-place-' + slot, name: label, coordinates,
      guidance: {icon: slot, color: colors.dark, label}}];
  }), [savedPlaces, language]);
  const visibleStations = useMemo(() => {
    if (!nearby || !currentViewport) return undefined;
    const {zoom, bounds: [west, south, east, north]} = currentViewport;
    return nearby.stations.filter(stop => {
      const mode = stop.stationMode ?? 'bus';
      if ((stationMode && mode !== stationMode) || zoom < homeStationPrefetchZoom[mode]) return false;
      if (mode !== 'bus') return true;
      const [longitude, latitude] = stop.coordinates;
      return longitude >= west && longitude <= east && latitude >= south && latitude <= north;
    });
  }, [nearby, stationMode, currentViewport]);
  const homeMarkers = useMemo(() => savedPins.length ? [...(visibleStations ?? []), ...savedPins] : visibleStations,
    [visibleStations, savedPins]);
  const resolvedZoom = guidance?.zoom ?? retainedViewport?.zoom ?? (overview
    ? israelZoom(screenWidth * 0.85, Math.max(height * 0.45, height - 2 * (insets.bottom + 150)))
    : approximate ? tuning.approximateLocationZoom : location ? tuning.preciseLocationZoom : undefined);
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
    const sub = AppState.addEventListener('change', state => {
      if (state !== 'active') {
        setBackdrop(undefined);
        setViewport(undefined);
        setPreservedScope(undefined);
        navigationCamera.current = undefined;
      }
    });
    return () => sub.remove();
  }, []);
  const held = locationStatus !== 'denied' && !hasActiveRide && (!approximate || backdrop?.approximate) ? backdrop : undefined;
  const frozen = (!focused || !resolvedCenter) && locationStatus !== 'denied' && (!approximate || navigationCamera.current?.approximate)
    ? navigationCamera.current : undefined;
  const cameraCenter = retainedViewport?.center ?? frozen?.center ?? resolvedCenter ?? held?.center;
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
      setRideSheetUsed(false);
      setSelectedStopId(undefined);
      setFiltersOpen(false);
    }
    if (!hasActiveRide) { setItineraryExpanded(false); setExploringRide(false); setSimToolsOpen(false); }
    if (!hasActiveRide || alert) setPreview(undefined);
  }, [hasActiveRide, arrival, closeRideSheet, alert]);

  const itineraryLabel = t('Itinerary', 'מסלול הנסיעה');
  const backToRideLabel = t('Back to ride', 'חזרה לנסיעה');
  const isSimulatedRide = hasActiveRide && activeJourney.source !== 'server';

  function recenter() {
    setFiltersOpen(false);
    setExploringRide(false);
    setSimToolsOpen(false);
    if (!journey) {
      requestPreciseLocation();
      if (locationStatus !== 'denied') {
        setPreservedScope(undefined);
        setRecenterKey(n => n + 1);
      }
    }
    if (!journey && !location) {
      if (locationStatus === 'denied') void Linking.openSettings().catch(retryLocation);
      else retryLocation();
      return;
    }
    setExploredFrom(undefined);
    setPreview(browsing ? activeJourney.currentStepIndex : undefined);
    if (journey) setRecenterKey(n => n + 1);
  }

  const handleSelectStop = useCallback((id: string) => {
    playHaptic('selection');
    setFiltersOpen(false);
    setSelectedStopId((previous) => previous === id ? undefined : id);
  }, []);
  const handleMapPress = useCallback(() => {
    setFiltersOpen(false);
    setSimToolsOpen(false);
    setItineraryExpanded(false);
    setSelectedStopId(undefined);
  }, []);

  return (
    <View style={[styles.screen, { width: screenWidth }]}>
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      <View style={styles.content} pointerEvents={showRideSheet || !focused ? 'none' : 'auto'} importantForAccessibility={showSplash || showRideSheet || !focused ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={showSplash || showRideSheet || !focused}>
        <View style={StyleSheet.absoluteFill}>
          <View style={Platform.OS === 'android' ? StyleSheet.absoluteFill : [styles.map, journey && { top: -68 - Math.max(0, mapBottom - mapTop), bottom: -68 - Math.max(0, mapTop - mapBottom) }]}>
            {cameraCenter ? <HomeMap
              key={viewportScope}
              paused={showRideSheet || !focused}
              center={cameraCenter}
              contentInset={Platform.OS === 'android' ? contentInset : undefined}
              onExplore={explore}
              onViewportSettled={journey ? undefined : onViewportSettled}
              onMapRotated={orientation.onMapRotated}
              northResetKey={orientation.northResetKey}
              zoom={retainedViewport?.zoom ?? (frozen ? frozen.zoom : resolvedCenter ? resolvedZoom : held?.zoom)}
              plainFallback={!guidance}
              cameraMode={guidance ? (exploringRide ? 'explore' : undefined) : retainedViewport || exploredFrom ? 'explore' : location ? 'follow' : undefined}
              animateCamera={!!guidance && reducedMotion === false}
              route={guidance?.route}
              attribution={false}
              stops={guidance?.markers ?? homeMarkers}
              selectedStopId={selectedStopId}
              onSelectStop={hasActiveRide ? undefined : handleSelectStop}
              userLocation={approximate ? undefined : !focused ? frozen?.location : location}
              showHeading={focused}
              onPress={handleMapPress}
              recenterKey={recenterKey}
            /> : <View style={[StyleSheet.absoluteFill, {backgroundColor: colors.mapBg}]} />}
          </View>
        </View>

        <View pointerEvents="box-none" style={[styles.attribution, { bottom: insets.bottom + 2, end: 12 + endInset }]}>
          {approximate && <Text style={styles.credit}>{message('approximateLocation')}</Text>}
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap</Text>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://openmaptiles.org/')}>© OpenMapTiles</Text>
        </View>

        {!hasActiveRide && filtersOpen && (
          <Pressable accessible={false} style={styles.filterBackdrop} onPress={() => setFiltersOpen(false)} />
        )}

        {!hasActiveRide && (
          <View pointerEvents="box-none" style={[styles.topBar, { top, start: 16 + insets.left, end: 16 + insets.right }]}>
            <View pointerEvents="none"><BrandBadge style={[styles.brand, showSplash && styles.hidden]} /></View>
            <View style={styles.filterGroup}>
              <FeedbackPressable accessibilityRole="button" accessibilityLabel={message('stationFilters')}
                accessibilityHint={stationMode ? modeName(stationMode) : message('allStations')}
                accessibilityState={{expanded: filtersOpen}} onPress={() => {
                  playHaptic('selection');
                  setFiltersOpen(value => !value);
                }} style={[styles.round, glass]}>
                <Icon name={stationMode ?? 'layers'} size={21} color={labelColor} />
              </FeedbackPressable>
              {filtersOpen && <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.filterMenu, glass]}>
                {([undefined, 'bus', 'train', 'lightRail'] as const).map((mode, index) => (
                  <View key={mode ?? 'all'}>
                    {index > 0 && <View style={styles.filterDivider} />}
                    <FeedbackPressable accessibilityRole="button"
                      accessibilityState={{selected: mode === stationMode}} style={styles.filterOption} onPress={() => {
                        playHaptic('selection');
                        setStationMode(mode);
                        setSelectedStopId(undefined);
                        setFiltersOpen(false);
                      }}>
                      <SystemText style={{color: labelColor, fontSize: 15}}>{mode ? modeName(mode) : message('allStations')}</SystemText>
                      {mode === stationMode && <Icon name="check" size={16} color={colors.ink} />}
                    </FeedbackPressable>
                  </View>
                ))}
              </Animated.View>}
            </View>
          </View>
        )}

        {journey && itineraryExpanded && !showSplash && (
          <Pressable testID="ride-itinerary-backdrop" accessible={false} importantForAccessibility="no"
            style={styles.itineraryBackdrop} onPress={() => setItineraryExpanded(false)} />
        )}
        {journey && guidance && !showSplash && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.activeRideBannerWrap, { bottom: dockTopOffset, maxHeight: Math.max(cardHeight, height - mapTop - dockTopOffset - 12), start: 16 + startInset, end: 16 + endInset }]}>
            <JourneyPlan
              expanded={itineraryExpanded}
              onExpandedChange={setItineraryExpanded}
              recenterKey={recenterKey}
              steps={journey.steps}
              currentStepIndex={activeJourney.currentStepIndex}
              busLine={routeLine}
              remainingMinutes={activeJourney.remainingMinutes}
              scheduledArrival={journey.scenario.arrival}
              acknowledgedUpdate={activeJourney.acknowledgedUpdate}
              onHeight={setCardHeight}
              onBrowse={browse}
            />
          </Animated.View>
        )}

        {alert && !showSplash && (
          <View pointerEvents="box-none" style={styles.alertWrap}>
            <FoldRideAlert alert={alert} onAcknowledge={activeJourney.acknowledgeDisruption}
              position={{ marginTop: mapTop + 10, marginStart: 16 + startInset, marginEnd: 16 + endInset }} />
          </View>
        )}

        {hasActiveRide && !showSplash && (
          <View pointerEvents="box-none" style={[styles.rideTools, { top, start: 16 + startInset, end: 16 + endInset }]}>
            <Animated.View testID="ride-details-toolbar"
              entering={morph.entering} exiting={morph.exiting} style={styles.rideDetails}
              onLayout={({ nativeEvent }) => setRideDetailsHeight(nativeEvent.layout.height)}>
              <View style={[styles.rideMetrics, fontScale > 1.3 && styles.stackedMetrics]}>
                <View style={styles.arrivalMetric}>
                  <Text variant="atlasFact" style={styles.arrivalTime}>{journey.scenario.arrival}</Text>
                  <Text variant="atlasKicker">{t('Planned arrival', 'הגעה מתוכננת')}</Text>
                </View>
                <Text variant="atlasFact" style={styles.durationValue}>
                  {t(`${activeJourney.remainingMinutes} min left`, `נותרו ${activeJourney.remainingMinutes} דק׳`)}
                </Text>
              </View>
              <Text accessibilityLiveRegion="polite" variant="atlasKicker">{rideMeta}</Text>
            </Animated.View>
          </View>
        )}

        {isSimulatedRide && simToolsOpen && !showSplash && (
          <Animated.View
            testID="ride-sim-controls"
            entering={morph.entering}
            exiting={morph.exiting}
            style={[styles.simPanel, { bottom: mapBottom + (itineraryExpanded ? 190 : 0) + 8, start: 16 + startInset, end: 16 + endInset }]}
          >
            <View style={styles.simHeader}>
              <Text variant="atlasSubhead">{message('simulationControls')}</Text>
              <FeedbackPressable
                accessibilityRole="button"
                accessibilityLabel={message('closeSimulationControls')}
                onPress={() => setSimToolsOpen(false)}
                style={styles.simClose}
              >
                <Icon name="close" size={16} color={atlas.ink} />
              </FeedbackPressable>
            </View>
            <View style={styles.simRow}>
              <View style={styles.simAction}><AtlasAction secondary label={message('nextCue')} onPress={activeJourney.advanceStep} /></View>
              <View style={styles.simAction}><AtlasAction secondary label={message('simulateAlert')} onPress={() => { setSimToolsOpen(false); activeJourney.triggerDisruption(); }} /></View>
            </View>
            <View style={styles.simSwitchRow}>
              <Text variant="atlasBody" style={styles.simSwitchLabel}>{message('autoSimulation')}</Text>
              <Switch
                accessibilityLabel={message('autoSimulation')}
                value={activeJourney.autoSimulate}
                onValueChange={activeJourney.setAutoSimulate}
                trackColor={{ true: atlas.action }}
              />
            </View>
            <AtlasAction
              secondary
              label={message('cycleFeedFreshness')}
              onPress={() => activeJourney.setFeedStatus(feedStatus === 'simulated' || feedStatus === 'live' ? 'stale' : feedStatus === 'stale' ? 'scheduled' : 'simulated')}
            />
          </Animated.View>
        )}

        {!hasActiveRide && failed && !selectedStop && (
          <View style={[styles.feedBadge, { top: top + 55, start: 16 + startInset }]}>
            <Text accessibilityRole="button" onPress={() => void retry()} style={styles.feedText}>{message('stationDataUnavailableRetry')}</Text>
          </View>
        )}
        {!selectedStop && (
          <View pointerEvents="box-none" style={styles.fixedMapControls}>
            <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.recenter, { end: 16 + insets.right, bottom: hasActiveRide ? mapBottom + (itineraryExpanded ? 190 : 0) + 8 : bottom + (bottomBarHeight || 68) + 18 }]}>
              {isSimulatedRide && <FeedbackPressable accessibilityRole="button"
              accessibilityLabel={message('simulationControls')} accessibilityState={{expanded: simToolsOpen}}
              style={[styles.round, glass]} onPress={() => {
                playHaptic('selection');
                setItineraryExpanded(false);
                setSimToolsOpen(open => !open);
              }}>
              <Icon name="ellipsis" size={22} color={labelColor} />
            </FeedbackPressable>}
              <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth} onRecenter={recenter}
                label={browsing ? message('backToCurrentStep') : hasActiveRide ? message('showWholeRoute') : location ? message('centerOnYourLocation') : locationStatus === 'denied' ? message('enableLocation') : message('centerMap')}
                hint={!location && !hasActiveRide ? (locationStatus === 'denied' ? message('manageLocationAccessForLoba') : message('tryGettingYourCurrentLocationAgain')) : undefined}
                color={browsing ? colors.white : labelColor} style={browsing && styles.follow} />
            </Animated.View>
          </View>
        )}
        {selectedStop && bottomBarHeight > 0 && (
          <StopPreview
            stop={selectedStop}
            bottom={bottom + bottomBarHeight + 24}
            onDismiss={() => setSelectedStopId(undefined)}
            onOpen={() => {
              if (station) queryClient.setQueryData(['transit', 'gtfs-stop', station.id], station);
              router.push({ pathname: '/station/[id]', params: { id: selectedStop.id } });
            }}
          />
        )}
        <HomeNavigation visible={!hasActiveRide && !arrival && !showSplash && !showRideSheet} onHeight={setBottomBarHeight}
          onDestination={destination => open(destination === 'profile' ? 'Profile' : 'Search')} onNewRide={beginRide} />
        {(hasActiveRide || arrival) && <RideNavigation render={destination => <View
          pointerEvents="box-none"
          onLayout={destination ? undefined : ({ nativeEvent }) => setBottomBarHeight(nativeEvent.layout.height)}
          style={[styles.bottomBar, glass, { bottom, width: barWidth }]}
        >
            {hasActiveRide && <NavigationHighlight active={destination} sideWidth={sideWidth} primaryWidth={primaryWidth} />}
            <FeedbackPressable
              accessibilityRole="button"
              onPress={hasActiveRide ? () => {
                playHaptic('warning');
                Alert.alert(message('endRide'), t('Stop guidance for this ride?', 'להפסיק את ההנחיות לנסיעה הזו?'), [
                  { text: t('Cancel', 'ביטול'), style: 'cancel' },
                  { text: message('endRide'), style: 'destructive', onPress: activeJourney.endJourney },
                ], { cancelable: true });
              } : () => {
                if (destination === 'search') router.replace('/profile');
                else if (!destination) open('Profile');
              }}
              style={[styles.action, hasActiveRide && { flex: 0, width: sideWidth }]}
            >
              <View style={[styles.secondary, hasActiveRide && styles.endRideCircle]}>
                <Icon name={hasActiveRide ? 'stop' : 'profile'} size={22} color={hasActiveRide ? colors.danger : labelColor} />
              </View>
              <SystemText maxFontSizeMultiplier={1.25} style={[styles.actionLabel, {color: labelColor}]}>
                {hasActiveRide ? message('endRide') : message('profile')}
              </SystemText>
            </FeedbackPressable>
            <FeedbackPressable testID={hasActiveRide ? 'home-active-ride' : 'home-new-ride'} accessibilityRole="button"
              accessibilityState={hasActiveRide ? {expanded: !destination && itineraryExpanded} : undefined}
              accessibilityLabel={hasActiveRide ? (destination ? backToRideLabel : itineraryLabel) : arrival ? t(`Arrived at ${arrival.destination}. New ride`,`הגעה אל ${arrival.destination}. נסיעה חדשה`) : undefined}
              accessibilityLiveRegion="polite"
              onPress={event => {
              if (hasActiveRide) {
                playHaptic('selection');
                setSimToolsOpen(false);
                setItineraryExpanded(open => !destination && !open);
              }
              if (destination) router.dismissTo('/');
              if (destination || hasActiveRide) return;
              newRideOpener.current = event?.currentTarget ?? null;
              if (arrival) dismissArrival();
              setSelectedStopId(undefined);
              setRideSheetUsed(true);
              setRideSheetOpen(true);
              setFiltersOpen(false);
              playHaptic('light');
            }} style={[styles.primary, hasActiveRide && { flex: 0, width: primaryWidth, backgroundColor: 'transparent' }]}>
              <Icon name={arrival ? 'check' : activeStep && journey ? (alert ? (alert.rerouteLine ? 'swap' : 'bus') : rideIcon(activeStep)) : 'plus'}
                size={21} strokeWidth={2.1} color={colors.ink} />
              <SystemText maxFontSizeMultiplier={1.25} style={styles.primaryLabel}>
                {arrival ? message('arrived') : hasActiveRide ? (destination ? backToRideLabel : itineraryLabel) : message('newRide')}
              </SystemText>
              {hasActiveRide && <RideDetailsChevron visible={!destination} expanded={!!destination || !itineraryExpanded} />}
              {hasActiveRide && journey && (
                <View pointerEvents="none" style={styles.rideProgress}>
                  <View style={[styles.rideProgressFill, {
                    width: `${Math.min(1, activeJourney.currentStepIndex / Math.max(1, journey.steps.length - 1)) * 100}%`,
                  }]} />
                </View>
              )}
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" accessibilityState={{selected: destination === 'search'}} onPress={() => {
              if (destination === 'profile') router.replace('/search');
              else if (!destination) { playHaptic('selection'); open('Search'); }
            }} style={[styles.action, hasActiveRide && { flex: 0, width: sideWidth }]}>
              <Icon name="search" size={22} color={labelColor} />
              <SystemText maxFontSizeMultiplier={1.25} style={[styles.actionLabel, {color: labelColor}]}>{message('search')}</SystemText>
            </FeedbackPressable>
        </View>} />}
      </View>

      {!showSplash && !hasActiveRide && !arrival && rideSheetUsed && <NewRideSheet open={showRideSheet} height={height} onDismiss={dismissNewRide} />}
      {showSplash && <Splash width={screenWidth} height={height} top={top} onFinish={finishSplash} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  content: { flex: 1, overflow: 'hidden' },
  map: { position: 'absolute', top: -68, bottom: -68, right: -68, left: -68 },
  topBar: { direction: 'ltr', position: 'absolute', zIndex: 5, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  glassLight: { backgroundColor: colors.glassSurface, borderColor: colors.glassBorder, borderWidth: 1 },
  brand: { boxShadow: `0px 6px 16px ${colors.shadowLight}` },
  hidden: { opacity: 0 },
  round: { width: 46, height: 46, borderRadius: 23, borderWidth: 1, alignItems: 'center', justifyContent: 'center', boxShadow: `0px 3px 12px ${colors.shadowLight}` },
  filterBackdrop: { ...StyleSheet.absoluteFill, zIndex: 4 },
  filterGroup: { alignItems: 'flex-end', zIndex: 4 },
  filterMenu: { position: 'absolute', top: 52, end: 0, minWidth: 156, borderRadius: 18, borderWidth: 1, padding: 5, boxShadow: `0px 4px 14px ${colors.shadow}` },
  filterDivider: { height: StyleSheet.hairlineWidth, backgroundColor: colors.border },
  filterOption: { minHeight: 44, paddingHorizontal: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  feedBadge: { position: 'absolute', maxWidth: '67%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.surface, borderRadius: 14, boxShadow: `0px 2px 8px ${colors.shadowLight}` },
  feedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  warningDot: { backgroundColor: colors.warning },
  feedText: { flexShrink: 1, fontSize: typeSize.hint, fontWeight: typeWeight.semibold, color: colors.ink },
  follow: { backgroundColor: colors.ink },
  fixedMapControls: { ...StyleSheet.absoluteFill, direction: 'ltr' },
  recenter: { gap: spacing.xs, position: 'absolute' },
  bottomBar: { direction: 'ltr', position: 'absolute', zIndex: 10, alignSelf: 'center', width: '100%', borderWidth: 1, borderRadius: 34, padding: 5, gap: 4,
    flexDirection: 'row', alignItems: 'center', boxShadow: `0px 5px 18px ${colors.shadow}` },
  action: { flex: 1, alignItems: 'center', justifyContent: 'center', minHeight: 50, minWidth: 44, gap: 2 },
  secondary: { alignItems: 'center', justifyContent: 'center', borderRadius: 12, minWidth: 28, minHeight: 24 },
  primary: { flex: 1.5, minWidth: 44, minHeight: 54, paddingHorizontal: 8, borderRadius: 28, backgroundColor: colors.brandGreen,
    flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center' },
  rideProgress: { position: 'absolute', bottom: 6, start: 16, end: 16, height: 2, borderRadius: 1, backgroundColor: colors.glassBorder },
  rideProgressFill: { height: 2, borderRadius: 1, backgroundColor: colors.ink },
  primaryLabel: { flexShrink: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink },
  endRideCircle: { backgroundColor: colors.dangerSoft },
  actionLabel: { textAlign: 'center', fontSize: 12, fontWeight: '600' },
  stop: { position: 'absolute', width: 25, height: 25, marginLeft: -12.5, marginTop: -12.5, justifyContent: 'center', alignItems: 'center' },
  stopSelected: { backgroundColor: colors.accentSoft, borderRadius: 15, boxShadow: `0px 0px 0px 4px ${colors.halo}` },
  attribution: { position: 'absolute', maxWidth: '95%', flexWrap: 'wrap', flexDirection: 'row', gap: 6, paddingHorizontal: 6, paddingVertical: 2, borderRadius: 6, backgroundColor: colors.glassSurface, opacity: 0.78 },
  credit: { color: colors.dark, fontSize: typeSize.micro, fontWeight: typeWeight.medium },
  itineraryBackdrop: { ...StyleSheet.absoluteFill, zIndex: 3 },
  activeRideBannerWrap: { position: 'absolute', zIndex: 4 },
  alertWrap: { ...StyleSheet.absoluteFill, zIndex: 5 },
  rideTools: { position: 'absolute', zIndex: 4 },
  rideDetails: { backgroundColor: atlas.paper, borderColor: atlas.rule, borderWidth: 1,
    borderRadius: radii.lg, paddingHorizontal: spacing.md, paddingVertical: spacing.xs, gap: 2 },
  rideMetrics: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  stackedMetrics: { flexDirection: 'column', alignItems: 'flex-start', gap: spacing.xs },
  arrivalMetric: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'baseline', gap: spacing.xs, flexShrink: 1 },
  arrivalTime: { fontVariant: ['tabular-nums'] },
  durationValue: { flexShrink: 1, fontVariant: ['tabular-nums'] },
  simPanel: { position: 'absolute', zIndex: 5, backgroundColor: atlas.paper, borderColor: atlas.rule, borderWidth: 1, borderRadius: radii.lg, padding: spacing.md, gap: spacing.sm, boxShadow: `0px 8px 24px ${colors.shadow}` },
  simHeader: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: spacing.sm },
  simClose: { width: 44, height: 44, borderRadius: 22, backgroundColor: atlas.soft, alignItems: 'center', justifyContent: 'center' },
  simRow: { flexDirection: 'row', gap: spacing.sm },
  simAction: { flex: 1 },
  simSwitchRow: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', minHeight: atlas.touch, gap: spacing.sm },
  simSwitchLabel: { flex: 1, minWidth: 0 },
});
