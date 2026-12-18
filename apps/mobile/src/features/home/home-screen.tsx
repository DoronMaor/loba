import { FeedbackPressable } from '@/components/feedback-pressable';
import { router } from 'expo-router';
import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { Animated, Easing, Linking, PanResponder, Platform, Pressable, StatusBar, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { Splash } from '@/animations/splash/splash';
import { useReducedMotion } from '@/animations/motion-preferences';
import { mockApi } from '@/api';
import { transitApi, type ApproachingBus } from '@/api/transit';
import { BrandBadge } from '@/components/brand/wordmark';
import { BusStopSign } from '@/components/bus-stop-sign';
import { Icon } from '@/components/icon';
import { NewRideSheet } from '@/features/planning/new-ride-sheet';
import { HomeMap } from './home-map';
import { openFreeMapCenter, openFreeMapZoom } from './open-free-map-config';
import { SampleApproachingBuses } from './sample-approaching-buses';
import { StopPreview } from './stop-preview';
import { useDeviceHeading } from './use-device-heading';
import { useDeviceLocation } from './use-device-location';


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
  const location = useDeviceLocation(!showSplash && !rideSheetOpen);
  const heading = useDeviceHeading(location !== undefined && !rideSheetOpen);
  const mapPoint = location ? projectMapPoint(location) : sampleMapPoint;
  const sampleOffsetX = sampleMapPoint.x - mapPoint.x;
  const sampleOffsetY = sampleMapPoint.y - mapPoint.y;
  const sampleAreaVisible = Math.abs(sampleOffsetX) < width && Math.abs(sampleOffsetY) < height;
  const reducedMotion = useReducedMotion();
  const headingRotation = useRef(new Animated.Value(0)).current;
  const previousHeading = useRef<number | undefined>(undefined);
  const compassRotation = useMemo(() => headingRotation.interpolate({
    inputRange: [0, 360], outputRange: ['0deg', '360deg'],
  }), [headingRotation]);

  useEffect(() => {
    if (heading === undefined) {
      previousHeading.current = undefined;
      return;
    }
    const previous = previousHeading.current;
    const wrappedPrevious = ((previous ?? heading) % 360 + 360) % 360;
    const target = (previous ?? heading) + ((heading - wrappedPrevious + 540) % 360 - 180);
    previousHeading.current = target;
    if (previous === undefined || reducedMotion !== false) {
      headingRotation.setValue(target);
      return;
    }
    const animation = Animated.timing(headingRotation, {
      toValue: target, duration: 180, easing: Easing.out(Easing.quad),
      useNativeDriver: Platform.OS !== 'web', isInteraction: false,
    });
    animation.start();
    return () => animation.stop();
  }, [heading, headingRotation, reducedMotion]);
  const closeRideSheet = useCallback(() => setRideSheetOpen(false), []);
  const [stops] = useState(mockApi.getHomeMap);
  const [selectedStopId, setSelectedStopId] = useState<string>();
  const [selectedBus, setSelectedBus] = useState<ApproachingBus>();
  const [bottomBarHeight, setBottomBarHeight] = useState(0);
  const selectedStop = selectedStopId && sampleAreaVisible ? transitApi.getStationPreview(selectedStopId) : undefined;
  const position = useRef({ x: 0, y: 0 });
  const mapOffset = useRef(new Animated.ValueXY()).current;
  const finishSplash = useCallback(() => {
    didPlaySplash = true;
    setShowSplash(false);
  }, []);
  const top = insets.top + 18;
  const bottom = insets.bottom + 23;
  const screenWidth = Platform.OS === 'web' ? Math.min(width, 480) : width;

  const pan = useMemo(() => PanResponder.create({
    onMoveShouldSetPanResponder: (_, gesture) => Math.abs(gesture.dx) + Math.abs(gesture.dy) > 9,
    onPanResponderMove: (_, { dx, dy }) => mapOffset.setValue({
      x: Math.max(-65, Math.min(65, position.current.x + dx)),
      y: Math.max(-65, Math.min(65, position.current.y + dy)),
    }),
    onPanResponderTerminate: () => mapOffset.setValue(position.current),
    onPanResponderRelease: (_, { dx, dy }) => {
      position.current = {
        x: Math.max(-65, Math.min(65, position.current.x + dx)),
        y: Math.max(-65, Math.min(65, position.current.y + dy)),
      };
    },
  }), [mapOffset]);

  function open(action: Action) {
    setSelectedStopId(undefined);
    router.push(actions[action]);
  }

  const [recenterKey, setRecenterKey] = useState(0);

  function recenter() {
    setRecenterKey((n) => n + 1);
  }

  return (
    <View style={[styles.screen, { width: screenWidth }]}>
      <StatusBar barStyle={showSplash ? 'light-content' : 'dark-content'} />
      <View style={styles.content} pointerEvents={rideSheetOpen ? 'none' : 'auto'} importantForAccessibility={showSplash || rideSheetOpen ? 'no-hide-descendants' : 'auto'} accessibilityElementsHidden={showSplash || rideSheetOpen}>
        <View style={StyleSheet.absoluteFill}>
          <View style={styles.map}>
            <HomeMap
              center={location}
              attribution={false}
              stops={sampleAreaVisible ? stops : undefined}
              selectedStopId={selectedStopId}
              onSelectStop={(id) => {
                setSelectedBus(undefined);
                setSelectedStopId((previous) => previous === id && !selectedBus ? undefined : id);
              }}
              userLocation={location}
              heading={heading}
              onPress={() => {
                setSelectedBus(undefined);
                setSelectedStopId(undefined);
              }}
              recenterKey={recenterKey}
            />
          </View>
        </View>

        <View pointerEvents="box-none" style={[styles.attribution, { top: top + 60, end: 15 + insets.right }]}>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://www.openstreetmap.org/copyright')}>© OpenStreetMap</Text>
          <Text style={styles.credit} accessibilityRole="link" onPress={() => void Linking.openURL('https://openmaptiles.org/')}>© OpenMapTiles</Text>
        </View>

        <View pointerEvents="box-none" style={[styles.topBar, { top, left: 15 + insets.left, right: 15 + insets.right }]}>
          <View pointerEvents="none"><BrandBadge style={[styles.brand, showSplash && styles.hidden]} /></View>
          <FeedbackPressable accessibilityRole="button" onPress={() => router.push('/explore-map')} style={styles.explore}>
            <Text style={styles.actionLabel}>Explore map</Text>
          </FeedbackPressable>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Profile" onPress={() => open('Profile')} style={styles.round}>
            <Icon name="profile" size={29} />
          </FeedbackPressable>
        </View>

        {!selectedStop && <FeedbackPressable accessibilityRole="button" accessibilityLabel={location ? 'Center on your location' : 'Center map'} onPress={recenter} style={[styles.round, styles.recenter, { right: 15 + insets.right, bottom: insets.bottom + (height < 600 ? 132 : 206) }]}>
          <Icon name="locate" size={28} />
        </FeedbackPressable>}
        {selectedStop && bottomBarHeight > 0 && (
          <View pointerEvents="box-none" style={[styles.previewPosition, { bottom: bottom + bottomBarHeight + 24 }]}>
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
          </View>
        )}
        <View
          pointerEvents="box-none"
          onLayout={({ nativeEvent }) => setBottomBarHeight(nativeEvent.layout.height)}
          style={[styles.bottomBar, { bottom }]}
        >
            <FeedbackPressable accessibilityRole="button" onPress={() => open('My rides')} style={styles.action}>
              <View style={[styles.round, styles.secondary]}><Icon name="calendar" size={31} /></View>
              <Text style={styles.actionLabel}>My rides</Text>
            </FeedbackPressable>
            <FeedbackPressable testID="home-new-ride" accessibilityRole="button" onPress={() => {
              setSelectedStopId(undefined);
              setRideSheetOpen(true);
            }} style={styles.action}>
              {({ pressed }) => (
                <>
                  <View style={[styles.primary, pressed && styles.primaryPressed]}>
                    <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width={104} height={104} viewBox="0 0 104 104">
                      <Circle cx={52} cy={52} r={43} fill="none" stroke={pressed ? '#a4ffb2' : '#62d574'} strokeWidth={3.6} strokeDasharray="10 9.3" strokeLinecap="round" />
                    </Svg>
                    <Icon name="plus" size={36} color="#fff" />
                  </View>
                  <Text style={styles.actionLabel}>New ride</Text>
                </>
              )}
            </FeedbackPressable>
            <FeedbackPressable accessibilityRole="button" onPress={() => open('Search')} style={styles.action}>
              <View style={[styles.round, styles.secondary]}><Icon name="search" size={32} /></View>
              <Text style={styles.actionLabel}>Search</Text>
            </FeedbackPressable>
        </View>
      </View>

      {rideSheetOpen && <NewRideSheet height={height} onDismiss={closeRideSheet} />}
      {showSplash && <Splash width={screenWidth} height={height} top={top} onFinish={finishSplash} />}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, alignSelf: 'center', backgroundColor: '#e5e9e0' },
  content: { flex: 1, overflow: 'hidden' },
  map: { position: 'absolute', top: -68, bottom: -68, right: -68, left: -68 },
  topBar: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  brand: { boxShadow: '0px 6px 16px #151b1826' },
  explore: { minHeight: 48, justifyContent: 'center', paddingHorizontal: 12, borderRadius: 24, backgroundColor: '#fcfcfa' },
  hidden: { opacity: 0 },
  round: { width: 54, height: 54, borderRadius: 30, backgroundColor: '#fcfcfa', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 6px 19px #2230202b' },
  recenter: { position: 'absolute' },
  previewPosition: { position: 'absolute', left: 0, right: 0 },
  bottomBar: { position: 'absolute', alignSelf: 'center', width: '100%', maxWidth: 460, flexDirection: 'row', alignItems: 'flex-end', justifyContent: 'space-evenly' },
  action: { alignItems: 'center', gap: 8, minWidth: 72 },
  secondary: { width: 70, height: 70, borderRadius: 35 },
  primary: { width: 104, height: 104, borderRadius: 52, backgroundColor: '#151716', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 10px 22px #41a65c66' },
  primaryPressed: { backgroundColor: '#223429', boxShadow: '0px 8px 26px #4fcb7480' },
  actionLabel: { fontSize: 16, fontWeight: '700', color: '#131614' },
  stop: { position: 'absolute', width: 25, height: 25, marginLeft: -12.5, marginTop: -12.5, justifyContent: 'center', alignItems: 'center' },
  stopSelected: { backgroundColor: '#d8efd9', borderRadius: 15, boxShadow: '0px 0px 0px 4px #7cce9466' },
  attribution: { position: 'absolute', flexDirection: 'row', gap: 6 },
  credit: { color: '#25382e', backgroundColor: '#fcfcfa', fontSize: 10, paddingHorizontal: 4, paddingVertical: 2 },
  location: { position: 'absolute', left: '50%', top: '50%', marginLeft: -39, marginTop: -39, width: 78, height: 78, borderRadius: 39, backgroundColor: '#6bc97b55', alignItems: 'center', justifyContent: 'center' },
  locationDot: { width: 23, height: 23, borderRadius: 12, borderWidth: 3, borderColor: '#fff', backgroundColor: '#141615' },
});
