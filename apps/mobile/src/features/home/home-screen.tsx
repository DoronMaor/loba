import { colors, radii, typography } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { confirmSelection, playHaptic } from '@/components/selection-feedback';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useState } from 'react';
import { Linking, Platform, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Animated from 'react-native-reanimated';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Defs, LinearGradient, Rect, Stop } from 'react-native-svg';

import { Splash } from '@/animations/splash/splash';
import { useMorph } from '@/animations/use-morph';
import { mockApi } from '@/api';
import { RideRing, rideAccent } from '@/features/journey/ride-ring';
import { rideGuidance, rideIcon } from '@/features/journey/ride-guidance';
import { transitApi, type ApproachingBus } from '@/api/transit';
import { BrandBadge } from '@/components/brand/wordmark';
import { Icon } from '@/components/icon';
import { NewRideSheet } from '@/features/planning/new-ride-sheet';
import { HomeMap } from './home-map';
import { openFreeMapCenter, openFreeMapZoom } from './open-free-map-config';
import { StopPreview } from './stop-preview';
import { useDeviceLocation } from './use-device-location';
import { useActiveJourney } from '@/features/journey/active-journey-context';


const actions = {
  'My rides': '/rides',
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
  const [showSplash, setShowSplash] = useState(() => !didPlaySplash);
  const [rideSheetOpen, setRideSheetOpen] = useState(false);
  const [confirmEndRide, setConfirmEndRide] = useState(false);
  const activeJourney = useActiveJourney();
  const { journey, routeLine, status, feedStatus } = activeJourney;
  const activeStep = journey?.steps[activeJourney.currentStepIndex];
  const alert = status === 'disrupted' ? journey?.scenario.disruptions[activeJourney.disruptionIndex] : undefined;
  const location = useDeviceLocation(true);
  const { arrival, dismissArrival } = activeJourney;
  const mapPoint = location ? projectMapPoint(location) : sampleMapPoint;
  const sampleOffsetX = sampleMapPoint.x - mapPoint.x;
  const sampleOffsetY = sampleMapPoint.y - mapPoint.y;
  const sampleAreaVisible = Math.abs(sampleOffsetX) < width && Math.abs(sampleOffsetY) < height;
  const closeRideSheet = useCallback(() => setRideSheetOpen(false), []);
  const [stops] = useState(mockApi.getHomeMap);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const [selectedBus, setSelectedBus] = useState<ApproachingBus>();
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const selectedStop = !journey && selectedStopId && sampleAreaVisible ? transitApi.getStationPreview(selectedStopId) : undefined;
  const finishSplash = useCallback(() => {
    didPlaySplash = true;
    setShowSplash(false);
  }, []);
  const top = insets.top + 18;
  const bottom = insets.bottom + 23;
  const screenWidth = Platform.OS === 'web' ? Math.min(width, 480) : width;

  const guidance = useMemo(() => journey && activeStep ? rideGuidance(
    journey.steps, activeJourney.currentStepIndex, journey.trip.origin, routeLine,
    feedStatus, screenWidth, height - top - bottom - 310,
  ) : undefined, [journey, activeStep, activeJourney.currentStepIndex, routeLine, feedStatus, screenWidth, height, top, bottom]);
  const activeLine = guidance?.line;

  function open(action: Action) {
    setConfirmEndRide(false);
    setSelectedStopId(undefined);
    router.push(actions[action]);
  }

  const [recenterKey, setRecenterKey] = useState(0);
  const morph = useMorph();
  const hasActiveRide = journey !== undefined;
  const showRideSheet = rideSheetOpen && !hasActiveRide;

  useEffect(() => {
    if (hasActiveRide) closeRideSheet();
    else setConfirmEndRide(false);
  }, [hasActiveRide, closeRideSheet]);

  function resumeRide() {
    playHaptic('light');
    setConfirmEndRide(false);
    activeJourney.setMode(status === 'disrupted' ? 'updates' : 'zen');
    router.push('/journey');
  }

  function recenter() {
    setConfirmEndRide(false);
    setRecenterKey((n) => n + 1);
  }

  const handleSelectStop = useCallback((id: string) => {
    confirmSelection();
    setSelectedBus(undefined);
    setSelectedStopId((previous) => previous === id ? undefined : id);
  }, []);
  const handleMapPress = useCallback(() => {
    setConfirmEndRide(false);
    setSelectedBus(undefined);
    setSelectedStopId(undefined);
  }, []);

  return (
    <View style={[styles.screen, { width: screenWidth }]}>
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      <View style={styles.content} pointerEvents={showRideSheet ? 'none' : 'auto'} importantForAccessibility={showSplash || showRideSheet ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={showSplash || showRideSheet}>
        <View style={StyleSheet.absoluteFill}>
          <View style={styles.map}>
            <HomeMap
              center={guidance?.center ?? location}
              zoom={guidance?.zoom}
              route={guidance?.route}
              attribution={false}
              stops={guidance?.markers ?? (sampleAreaVisible ? stops : undefined)}
              selectedStopId={selectedStopId}
              onSelectStop={hasActiveRide ? undefined : handleSelectStop}
              userLocation={location}
              showHeading
              onPress={handleMapPress}
              recenterKey={recenterKey}
            />
          </View>
        </View>

        <View pointerEvents="box-none" style={[styles.attribution, { bottom: insets.bottom + 4, end: 12 + insets.right }]}>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap</Text>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://openmaptiles.org/')}>© OpenMapTiles</Text>
        </View>

        <View pointerEvents="box-none" style={[styles.topBar, { top, left: 15 + insets.left, right: 15 + insets.right }]}>
          <View pointerEvents="none"><BrandBadge style={[styles.brand, showSplash && styles.hidden]} /></View>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => open('Profile')} style={styles.round}>
            <Icon name="profile" size={29} />
          </FeedbackPressable>
        </View>

        {hasActiveRide && !showSplash && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.activeRideBannerWrap, { top: top + 82, left: 15 + insets.left, right: 15 + insets.right }]}>
            <FeedbackPressable
              accessibilityRole="button"
              onPress={resumeRide}
              style={styles.activeRideBanner}
            >
              {activeLine ? (
                <View style={[styles.activeLine, activeStep?.kind === 'rail' && styles.activeRail]}>
                  <Icon name={activeStep?.kind === 'rail' ? 'rail' : 'bus'} size={17} color={colors.white} />
                  <Text style={styles.activeLineText}>{activeLine}</Text>
                </View>
              ) : <View style={styles.activeRideDot} />}
              <View style={styles.activeRideCopy}>
                <Text style={styles.activeRideTitle} accessibilityLiveRegion="polite">{alert?.action ?? guidance?.title}</Text>
                <Text style={styles.activeRideSub}>{alert?.detail ?? guidance?.detail}</Text>
                <Text style={styles.activeRideMeta}>
                  {activeJourney.remainingMinutes} min left · Sample route{feedStatus === 'scheduled' ? ' · Scheduled only' : feedStatus === 'stale' ? ' · Stale feed' : ''}
                </Text>
              </View>
              <Text style={styles.activeRideChevron}>›</Text>
            </FeedbackPressable>
          </Animated.View>
        )}

        {!selectedStop && (
          <Animated.View entering={morph.entering} exiting={morph.exiting} style={[styles.recenter, { right: 15 + insets.right, bottom: insets.bottom + (height < 600 ? 132 : 206) }]}>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={hasActiveRide ? 'Center current step' : location ? 'Center on your location' : 'Center map'} onPress={recenter} style={styles.round}>
              <Icon name="locate" size={28} />
            </FeedbackPressable>
          </Animated.View>
        )}
        {selectedStop && bottomBarHeight > 0 && (
          <Animated.View pointerEvents="box-none" entering={morph.entering} exiting={morph.exiting} style={[styles.previewPosition, { bottom: bottom + bottomBarHeight + 24 }]}>
            <StopPreview
              key={selectedStop.id}
              stop={selectedStop}
              bus={selectedBus}
              onOpen={() => {
                if (selectedBus) {
                  setSelectedBus(undefined);
                  return;
                }
                router.push({ pathname: '/station/[id]', params: { id: selectedStop.id } });
              }}
            />
          </Animated.View>
        )}
        <View pointerEvents="none" style={[styles.bottomFade, { height: insets.bottom + 150 }]}>
          <Svg width="100%" height="100%">
            <Defs>
              <LinearGradient id="home-bottom-fade" x1="0" y1="0" x2="0" y2="1">
                <Stop offset="0" stopColor="#f7f6f5" stopOpacity={0} />
                <Stop offset="0.55" stopColor="#f7f6f5" stopOpacity={0.62} />
                <Stop offset="1" stopColor="#f7f6f5" stopOpacity={0.92} />
              </LinearGradient>
            </Defs>
            <Rect width="100%" height="100%" fill="url(#home-bottom-fade)" />
          </Svg>
        </View>
        <View
          pointerEvents="box-none"
          onLayout={({ nativeEvent }) => setBottomBarHeight(nativeEvent.layout.height)}
          style={[styles.bottomBar, { bottom }]}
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
                playHaptic('light');
                activeJourney.endJourney();
              } : () => open('My rides')}
              style={[styles.action, hasActiveRide && styles.rideSideAction]}
            >
              <View style={[styles.round, styles.secondary, hasActiveRide && styles.endRideCircle, hasActiveRide && confirmEndRide && styles.confirmEndCircle]}>
                <Icon name={hasActiveRide ? 'stop' : 'calendar'} size={31} color={hasActiveRide ? confirmEndRide ? '#fff' : '#8b352e' : undefined} />
              </View>
              <Text style={[styles.actionLabel, hasActiveRide && confirmEndRide && styles.confirmEndLabel]}>
                {hasActiveRide ? confirmEndRide ? 'Are you sure?' : 'End ride' : 'My rides'}
              </Text>
            </FeedbackPressable>
            <FeedbackPressable testID={hasActiveRide ? 'home-active-ride' : 'home-new-ride'} accessibilityRole="button"
              accessibilityLabel={arrival ? `Arrived at ${arrival.destination}. New ride` : undefined}
              accessibilityLiveRegion="polite"
              onPress={hasActiveRide ? resumeRide : () => {
              if (arrival) dismissArrival();
              playHaptic('light');
              setSelectedStopId(undefined);
              setRideSheetOpen(true);
            }} style={styles.action}>
              {({ pressed }) => (
                <>
                  <View style={[styles.primary, pressed && styles.primaryPressed, hasActiveRide && (pressed ? styles.activeRidePressed : styles.activeRideCircle)]}>
                    {arrival ? (
                      <RideRing size={104} progress={1} color={colors.greenBright}>
                        <Icon name="check" size={44} color={colors.greenBright} />
                      </RideRing>
                    ) : activeStep && journey ? (
                      <RideRing size={104} progress={activeJourney.currentStepIndex / Math.max(1, journey.steps.length - 1)}
                        color={alert?.color ?? rideAccent(activeStep)}>
                        <Icon name={alert ? (alert.rerouteLine ? 'swap' : 'bus') : rideIcon(activeStep)}
                          size={36} color={alert?.color ?? colors.white} />
                      </RideRing>
                    ) : (
                      <>
                        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={104} height={104} viewBox="0 0 104 104">
                          <Circle cx={52} cy={52} r={43} fill="none" stroke={pressed ? '#a4ffb2' : '#62d574'} strokeWidth={3.6} strokeDasharray="10 9.3" strokeLinecap="round" />
                        </Svg>
                        <Icon name="plus" size={36} color={colors.white} />
                      </>
                    )}
                  </View>
                  <Text style={styles.actionLabel}>{arrival ? 'Arrived' : hasActiveRide ? 'Active ride' : 'New ride'}</Text>
                </>
              )}
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" onPress={() => open('Search')} style={[styles.action, hasActiveRide && styles.rideSideAction]}>
              <View style={[styles.round, styles.secondary]}><Icon name="search" size={32} /></View>
              <Text style={styles.actionLabel}>Search</Text>
            </FeedbackPressable>
        </View>
      </View>

      {!showSplash && showRideSheet && <NewRideSheet height={height} onDismiss={closeRideSheet} />}
      {showSplash && <Splash width={screenWidth} height={height} top={top} onFinish={finishSplash} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignSelf: 'center', backgroundColor: '#f2f3f5' },
  content: { flex: 1, overflow: 'hidden' },
  map: { position: 'absolute', top: -68, bottom: -68, right: -68, left: -68 },
  topBar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { boxShadow: '0px 6px 16px #151b1826' },
  hidden: { opacity: 0 },
  round: { width: 54, height: 54, borderRadius: 30, backgroundColor: '#fcfcfa', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 6px 19px #2230202b' },
  recenter: { position: 'absolute' },
  previewPosition: { position: 'absolute', left: 0, right: 0 },
  bottomFade: { position: 'absolute', left: 0, right: 0, bottom: 0 },
  bottomBar: { position: 'absolute', alignSelf: 'center', width: '100%', maxWidth: 460, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-evenly' },
  action: { alignItems: 'center', gap: 8, minWidth: 72 },
  secondary: { width: 70, height: 70, borderRadius: 35 },
  primary: { width: 104, height: 104, borderRadius: 52, backgroundColor: '#151716', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 22px #41a65c66' },
  primaryPressed: { backgroundColor: '#223429', boxShadow: '0px 8px 26px #4fcb7480' },
  activeRideCircle: { backgroundColor: colors.dark },
  activeRidePressed: { backgroundColor: '#326247' },
  endRideCircle: { backgroundColor: '#fff5f2' },
  rideSideAction: { width: '30%', maxWidth: 100 },
  confirmEndCircle: { backgroundColor: '#b62f2a' },
  confirmEndLabel: { color: '#8b352e', fontSize: 14, textAlign: 'center' },
  actionLabel: { fontSize: 16, fontWeight: '700', color: '#131614' },
  stop: { position: 'absolute', width: 25, height: 25, marginLeft: -12.5, marginTop: -12.5, justifyContent: 'center', alignItems: 'center' },
  stopSelected: { backgroundColor: '#d8efd9', borderRadius: 15, boxShadow: '0px 0px 0px 4px #7cce9466' },
  attribution: { position: 'absolute', flexDirection: 'row', gap: 6 },
  credit: { color: '#141d18', fontSize: 9, fontWeight: '500' },
  location: { position: 'absolute', left: '50%', top: '50%', marginLeft: -39, marginTop: -39, width: 78, height: 78, borderRadius: 39, backgroundColor: '#6bc97b55', alignItems: 'center', justifyContent: 'center' },
  locationDot: { width: 23, height: 23, borderRadius: 12, borderWidth: 3, borderColor: '#fff', backgroundColor: '#141615' },
  activeRideBannerWrap: { position: 'absolute', zIndex: 4 },
  activeRideBanner: {
    flexDirection: 'row',
    alignItems: 'center',
    gap: 10,
    backgroundColor: '#19241e',
    borderWidth: 1,
    borderColor: '#35473e',
    borderRadius: 18,
    paddingHorizontal: 14,
    paddingVertical: 10,
    boxShadow: '0px 6px 18px #151b1838',
  },
  activeLine: { flexDirection: 'row', alignItems: 'center', gap: 4, backgroundColor: colors.blue, borderRadius: radii.sm, padding: 8 },
  activeRail: { backgroundColor: colors.rail },
  activeLineText: { ...typography.body, color: colors.white },
  activeRideDot: { width: 10, height: 10, borderRadius: 5, backgroundColor: '#72df95' },
  activeRideCopy: { flex: 1, gap: 1 },
  activeRideMeta: { fontSize: 12, color: '#c1c9c4', marginTop: 3 },
  activeRideTitle: { color: '#ffffff', fontSize: 14, fontWeight: '700' },
  activeRideSub: { color: '#72df95', fontSize: 12, fontWeight: '600' },
  activeRideChevron: { color: '#72df95', fontSize: 22, fontWeight: '600' },
});
