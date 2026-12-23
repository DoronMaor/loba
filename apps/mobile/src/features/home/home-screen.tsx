import { typeSize, typeWeight } from '@/theme/typography';
import { atlas, colors, typography } from '@/theme';
import { AtlasAction, AtlasHeading, atlasCopy as t } from '@/components/fold-atlas';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { playHaptic } from '@/components/selection-feedback';
import { router, useFocusEffect } from 'expo-router';
import { useCallback, useEffect, useLayoutEffect, useMemo, useRef, useState } from 'react';
import { restoreMapFocus } from './restore-map-focus';
import { AppState, type HostInstance, Linking, Platform, ScrollView, StatusBar, StyleSheet, useWindowDimensions, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';


import { Splash } from '@/animations/splash/splash';
import { useReducedMotion } from '@/animations/motion-preferences';
import { useMorph } from '@/animations/use-morph';

import { FoldRideAlert } from '@/features/journey/fold-ride-alert';
import { JourneyPlan } from '@/features/journey/journey-plan';
import { journeyMap } from '@/features/journey/ride-guidance';
import { useHomeTransit } from './use-home-transit';
import { BrandBadge } from '@/components/brand/wordmark';
import { Icon } from '@/components/icon';
import { NewRideSheet } from '@/features/planning/new-ride-sheet';
import { israelCenter, israelZoom } from './initial-camera';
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
  const { width, height, fontScale } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const activeJourney = useActiveJourney();
  const [showSplash, setShowSplash] = useState(() => !didPlaySplash && !activeJourney.journey && !activeJourney.arrival);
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
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const {nearby, preview: selectedStop, failed, retry} = useHomeTransit(!journey && sampleAreaVisible, selectedStopId);
  const finishSplash = useCallback(() => {
    didPlaySplash = true;
    setShowSplash(false);
  }, []);
  const top = insets.top + 18;
  const bottom = insets.bottom + 23;
  const compact = height < 620 || fontScale >= 1.5;
  const screenWidth = Platform.OS === 'web' ? Math.min(width, 480) : width;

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
  const rideMeta = feedStatus === 'scheduled' ? t('Scheduled only','לוח זמנים בלבד') : feedStatus === 'stale' ? t('Stale feed','נתונים לא עדכניים') : activeJourney.source==='server' && feedStatus==='live' ? t('Live service feed','נתוני שירות בזמן אמת') : t('Simulated tracking','מעקב בהדמיה');

  function open(action: Action) {
    setConfirmEndRide(false);
    setSelectedStopId(undefined);
    router.push(actions[action]);
  }

  const [recenterKey, setRecenterKey] = useState(0);
  const morph = useMorph();
  const hasActiveRide = journey !== undefined;
  const requestPreciseLocation = useLocationIntent(hasActiveRide);
  const [focused, setFocused] = useState(true);
  useFocusEffect(useCallback(() => { setFocused(true); return () => setFocused(false); }, []));
  const showRideSheet = rideSheetOpen && !hasActiveRide && !arrival;
  const resolvedZoom = guidance?.zoom ?? (overview ? israelZoom(screenWidth * 0.85, Math.max(height * 0.45, height - 2 * (insets.bottom + 150))) : approximate ? 11 : undefined);
  // The Home route owns the renderer, not the location subscription. Keep the
  // mounted map through Results even though off-route GPS releases its fix.
  const [backdrop, setBackdrop] = useState<{center:[number, number]; zoom?:number; approximate:boolean}>();
  useLayoutEffect(() => {
    if (locationStatus === 'denied' || (approximate && backdrop && !backdrop.approximate) || hasActiveRide || (!showRideSheet && resolvedCenter)) {
      if (backdrop) setBackdrop(undefined);
    } else if (showRideSheet && !backdrop && resolvedCenter && (!AppState.currentState || AppState.currentState === 'active')) {
      setBackdrop({center:resolvedCenter, zoom:resolvedZoom, approximate});
    }
  }, [locationStatus, approximate, hasActiveRide, showRideSheet, backdrop, resolvedCenter, resolvedZoom]);
  useEffect(() => {
    const sub = AppState.addEventListener('change', state => { if (state !== 'active') setBackdrop(undefined); });
    return () => sub.remove();
  }, []);
  const held = locationStatus !== 'denied' && !hasActiveRide && (!approximate || backdrop?.approximate) ? backdrop : undefined;
  const cameraCenter = resolvedCenter ?? held?.center;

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
      if (locationStatus === 'denied' && Platform.OS !== 'web') void Linking.openSettings().catch(retryLocation);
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
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      <View style={styles.content} pointerEvents={showRideSheet ? 'none' : 'auto'} importantForAccessibility={showSplash || showRideSheet ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={showSplash || showRideSheet}>
        <View style={StyleSheet.absoluteFill}>
          <View style={Platform.OS === 'android' ? StyleSheet.absoluteFill : [styles.map, journey && { top: -68 - Math.max(0, mapBottom - mapTop), bottom: -68 - Math.max(0, mapTop - mapBottom) }]}>
            {cameraCenter ? <HomeMap
              key={locationStatus === 'denied' ? 'public' : approximate ? 'approximate' : 'home'}
              paused={showRideSheet || !focused}
              center={cameraCenter}
              contentInset={Platform.OS === 'android' ? contentInset : undefined}
              onExplore={explore}
              zoom={resolvedCenter ? resolvedZoom : held?.zoom}
              plainFallback={!guidance}
              cameraMode={guidance ? (exploringRide ? 'explore' : undefined) : exploredFrom ? 'explore' : location ? 'follow' : undefined}
              animateCamera={!!guidance && reducedMotion === false}
              route={guidance?.route}
              attribution={false}
              stops={guidance?.markers ?? nearby?.stations}
              selectedStopId={selectedStopId}
              onSelectStop={hasActiveRide ? undefined : handleSelectStop}
              userLocation={approximate ? undefined : location}
              showHeading
              onPress={handleMapPress}
              recenterKey={recenterKey}
            /> : <View style={[StyleSheet.absoluteFill, {backgroundColor: colors.mapBg}]} />}
          </View>
        </View>

        <View pointerEvents="box-none" style={[styles.attribution, { bottom: insets.bottom + 4, end: 12 + insets.right }]}>
          {approximate && <Text style={styles.credit}>{t('Approximate location','מיקום משוער')}</Text>}
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap</Text>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://openmaptiles.org/')}>© OpenMapTiles</Text>
        </View>

        {!hasActiveRide && (
          <View pointerEvents="box-none" style={[styles.topBar, { top, left: 15 + insets.left, right: 15 + insets.right }]}>
            <View pointerEvents="none"><BrandBadge style={[styles.brand, showSplash && styles.hidden]} /></View>
          </View>
        )}

        {journey && guidance && !showSplash && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.activeRideBannerWrap, { top, maxHeight: height - top - mapBottom - 12, left: 15 + insets.left, right: 15 + insets.right }]}>
            {alert ? (
              <FoldRideAlert alert={alert} onPress={resumeRide}/>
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
             {failed ? <Text accessibilityRole="button" onPress={() => void retry()} style={styles.feedText}>{t('Station data unavailable · Retry','נתוני התחנות אינם זמינים · ניסיון נוסף')}</Text> :
              <Text style={styles.feedText}>{t('Sample stations','תחנות לדוגמה')}</Text>}
          </View>
        )}
        {!selectedStop && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.recenter, { right: 15 + insets.right, bottom: bottom + (bottomBarHeight || 154) + 12 }]}>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={browsing ? t('Back to current step','חזרה לשלב הנוכחי') : hasActiveRide ? t('Show whole route','הצגת כל המסלול') : location ? t('Center on your location','מרכוז לפי המיקום שלי') : locationStatus === 'denied' ? t('Enable location','הפעלת מיקום') : t('Center map','מרכוז המפה')} accessibilityHint={!location && !hasActiveRide ? (locationStatus === 'denied' ? t('Manage location access for Loba.','ניהול הרשאת המיקום של לובה.') : t('Try getting your current location again.','ניסיון נוסף לאיתור המיקום הנוכחי.')) : undefined} onPress={recenter} style={[styles.round, browsing && styles.follow]}>
              <Icon name="locate" size={28} color={browsing ? colors.white : colors.ink} />
            </FeedbackPressable>
          </Animated.View>
        )}
        {selectedStop && bottomBarHeight > 0 && (
          <Animated.View pointerEvents="box-none" entering={morph.entering} exiting={morph.exiting} style={[styles.previewPosition, { bottom: bottom + bottomBarHeight + 24 }]}>
            <StopPreview
              key={selectedStop.id}
              stop={selectedStop}
              onDismiss={() => setSelectedStopId(undefined)}
              onOpen={() => {
                router.push({ pathname: '/station/[id]', params: { id: selectedStop.id } });
              }}
            />
          </Animated.View>
        )}
        <View onLayout={({ nativeEvent }) => setBottomBarHeight(nativeEvent.layout.height)}
          style={[styles.bottomBar, { bottom, maxHeight: height * (compact ? 0.42 : 0.47) }]}>
          <ScrollView bounces={false} keyboardShouldPersistTaps="handled" contentContainerStyle={styles.dock}>
            {!hasActiveRide && <AtlasHeading compact eyebrow={t('FIELD NOTES / HOME', 'אטלס / הבית')}
              title={arrival?.destination ?? t('Plan from here.', 'מתכננים מכאן.')}
              detail={!arrival && !selectedStop && !compact ? (
                exploredFrom ? t('Exploring the map', 'עיון במפה') :
                location ? (approximate ? t('Approximate location', 'מיקום משוער') : t('Current location', 'המיקום הנוכחי')) :
                savedCenter ? t('Last viewed area', 'האזור האחרון שהוצג') : t('Israel', 'ישראל')) : undefined} />}
            <AtlasAction testID={hasActiveRide ? 'home-active-ride' : 'home-new-ride'}
              label={hasActiveRide ? t('Active ride','הנסיעה הפעילה') : t('Plan a ride','תכנון נסיעה')}
              accessibilityLabel={arrival ? t(`Arrived at ${arrival.destination}. New ride`,`הגעה אל ${arrival.destination}. נסיעה חדשה`) : undefined}
              onPress={hasActiveRide ? resumeRide : event => {
                newRideOpener.current = event?.currentTarget ?? null;
                if (arrival) dismissArrival();
                setSelectedStopId(undefined);
                setRideSheetOpen(true);
              }}/>
            <View style={styles.dockNav}>
              <FeedbackPressable accessibilityRole="button" onPress={() => open('Profile')} style={styles.navButton}>
                <Icon name="profile" size={18}/><Text style={styles.navLabel}>{t('Profile','פרופיל')}</Text>
              </FeedbackPressable>
              <FeedbackPressable accessibilityRole="button" onPress={() => open('Search')} style={styles.navButton}>
                <Icon name="search" size={18}/><Text style={styles.navLabel}>{t('Search','חיפוש')}</Text>
              </FeedbackPressable>
              {hasActiveRide && <FeedbackPressable accessibilityRole="button" onPress={() => {
                if (!confirmEndRide) { playHaptic('warning'); setConfirmEndRide(true); return; }
                setConfirmEndRide(false); activeJourney.endJourney();
              }} style={styles.navButton}>
                <Text style={[styles.navLabel, {color: colors.danger}]}>{confirmEndRide ? t('Are you sure?','לסיים עכשיו?') : t('End ride','סיום נסיעה')}</Text>
              </FeedbackPressable>}
            </View>
          </ScrollView>
        </View>
      </View>

      {!showSplash && showRideSheet && <NewRideSheet height={height} onDismiss={dismissNewRide} />}
      {showSplash && <Splash width={screenWidth} height={height} top={top} onFinish={finishSplash} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  content: { flex: 1, overflow: 'hidden' },
  map: { position: 'absolute', top: -68, bottom: -68, right: -68, left: -68 },
  topBar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { boxShadow: `0px 6px 16px ${colors.shadowLight}` },
  hidden: { opacity: 0 },
  round: { width: 54, height: 54, borderRadius: 30, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', boxShadow: `0px 6px 19px ${colors.shadow}` },
  feedBadge: { position: 'absolute', maxWidth: '67%', flexDirection: 'row', alignItems: 'center', gap: 6, paddingVertical: 6, paddingHorizontal: 10, backgroundColor: colors.surface, borderRadius: 14, boxShadow: `0px 2px 8px ${colors.shadowLight}` },
  feedDot: { width: 7, height: 7, borderRadius: 4, backgroundColor: colors.accent },
  warningDot: { backgroundColor: colors.warning },
  feedText: { flexShrink: 1, fontSize: typeSize.hint, fontWeight: typeWeight.semibold, color: colors.ink },
  follow: { backgroundColor: colors.ink },
  recenter: { position: 'absolute' },
  previewPosition: { position: 'absolute', left: 0, right: 0 },
  bottomBar: { position: 'absolute', start: 10, end: 10, borderRadius: atlas.radius, borderWidth: 1, borderColor: atlas.rule, backgroundColor: atlas.paper, overflow: 'hidden' },
  dock: { paddingHorizontal: atlas.gutter, paddingTop: 10, rowGap: 6 },
  dockNav: { flexDirection: 'row', flexWrap: 'wrap', alignItems: 'center', justifyContent:'space-around', borderTopWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
  navButton: { minHeight: atlas.touch, paddingHorizontal: 5, flexDirection:'row', alignItems:'center', justifyContent:'center', gap:5, maxWidth:'100%' },
  navLabel: { ...typography.description, fontWeight:typeWeight.semibold, color:atlas.ink, flexShrink:1 },
  stop: { position: 'absolute', width: 25, height: 25, marginLeft: -12.5, marginTop: -12.5, justifyContent: 'center', alignItems: 'center' },
  stopSelected: { backgroundColor: colors.accentSoft, borderRadius: 15, boxShadow: `0px 0px 0px 4px ${colors.halo}` },
  attribution: { position: 'absolute', maxWidth: '95%', flexWrap: 'wrap', flexDirection: 'row', gap: 6, paddingHorizontal: 5, borderRadius: 5, backgroundColor: colors.surface },
  credit: { color: colors.dark, fontSize: typeSize.micro, fontWeight: typeWeight.medium },
  activeRideBannerWrap: { position: 'absolute', zIndex: 4 },
});
