import { useCallback, useMemo, useRef, useState } from 'react';
import { restoreMapFocus } from '../home/restore-map-focus';
import type { ComponentRef } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { PreviewRoute } from '@/api/planning';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { JourneyPlan } from '@/features/journey/journey-plan';
import { colors } from '@/theme';
import { buildJourneySteps, type JourneyStep } from '@/api/journey';
import { HomeMap, MapFallback } from '@/features/home/home-map';
import { journeyMap } from '@/features/journey/ride-guidance';
import { routeMapCenter, routeMapZoom } from '@/api/route-map';
import { OpenFreeMap } from '@/features/home/open-free-map';
import { PreviewMap } from './planning-ui';

export function JourneyMapPreview({ route, origin, destination }: {
  route: PreviewRoute;
  origin: string;
  destination: string;
}) {
  const [size, setSize] = useState<{ width: number; height: number }>();
  const [expanded, setExpanded] = useState(false);
  const opener = useRef<ComponentRef<typeof Pressable>>(null);
  const restoreFocus = useCallback(() => restoreMapFocus(() => opener.current), []);
  const close = useCallback(() => {
    setExpanded(false);
    if (Platform.OS !== 'ios') restoreFocus();
  }, [restoreFocus]);
  const reducedMotion = useReducedMotion();
  const steps = useMemo(() => buildJourneySteps(route, { origin, destination: { name: destination } }),
    [route, origin, destination]);
  const map = useMemo(() => size && journeyMap(steps, 0, origin, undefined, 'scheduled', size.width, size.height),
    [steps, origin, size]);

  return (
    <>
      <View accessibilityElementsHidden={expanded} importantForAccessibility={expanded ? 'no-hide-descendants' : 'auto'} testID="inline-route-map-frame" style={StyleSheet.absoluteFill} onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        if (width && height && (width !== size?.width || height !== size.height)) setSize({ width, height });
      }}>
        {map && (expanded ? <MapFallback center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} /> :
          <HomeMap interactive={false} center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} />)}
        <Pressable ref={opener} accessibilityRole="button" accessibilityLabel="Expand route map"
          onPress={() => setExpanded(true)} style={({pressed}) => [styles.expand, pressed && {opacity:0.8}]}>
          <View style={styles.circle}><Icon name="expand" size={22} /></View>
        </Pressable>
      </View>
      {/* Keep the lightweight host mounted for the native dismiss transition. The
          expensive body mounts only while the host presents; the covered inline map sleeps. */}
      <Modal visible={expanded} presentationStyle="fullScreen"
        animationType={reducedMotion === false ? 'slide' : 'none'}
        onDismiss={Platform.OS === 'ios' ? restoreFocus : undefined} onRequestClose={close} statusBarTranslucent>
        <FullScreenRoute steps={steps} origin={origin} visible={expanded} close={close} />
      </Modal>
    </>
  );
}

function FullScreenRoute({ steps, origin, visible, close }: { steps: JourneyStep[]; origin: string; visible: boolean; close: () => void }) {
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [cardHeight, setCardHeight] = useState(83);
  const [selected, setSelected] = useState(0);
  const [overview, setOverview] = useState(true);
  const browse = useCallback((index: number) => { setSelected(index); setOverview(false); }, []);
  const [recenterKey, setRecenterKey] = useState(0);
  const top = insets.top + 18;
  const bottom = insets.bottom + 32;
  const available = height - top - bottom - 60;
  const map = useMemo(() => journeyMap(steps, selected, origin, undefined, 'scheduled', width,
    available - cardHeight, overview ? undefined : selected), [steps, origin, width, available, cardHeight, selected, overview]);

  return (
    <View style={styles.screen} accessibilityViewIsModal onAccessibilityEscape={close}>
      {visible ? <HomeMap center={map.center} zoom={map.zoom} route={map.route} stops={map.markers}
        animateCamera={reducedMotion === false} recenterKey={recenterKey} /> :
        <MapFallback center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} />}
      <View style={[styles.banner, { top, maxHeight: available, left: insets.left + 15, right: insets.right + 15 }]}>
        <JourneyPlan preview steps={steps} currentStepIndex={0} onBrowse={browse} onHeight={setCardHeight} />
      </View>
      <View pointerEvents="box-none" style={[styles.actions, { bottom, left: insets.left + 15, right: insets.right + 15 }]}>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Close route map" onPress={close} style={styles.circle}>
          <Icon name="close" size={24} />
        </FeedbackPressable>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Show whole route"
          onPress={() => { setOverview(true); setRecenterKey((key) => key + 1); }} style={styles.circle}>
          <Icon name="locate" size={26} />
        </FeedbackPressable>
      </View>
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  expand: { ...StyleSheet.absoluteFill, alignItems: 'flex-end', padding: 10 },
  banner: { position: 'absolute', alignSelf: 'center', maxWidth: 480, marginHorizontal: 'auto' },
  actions: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, boxShadow: `0px 4px 14px ${colors.shadow}` },
});

export function RouteMapPreview({ pin = false }: { pin?: boolean }) {
  return (
    <>
      <OpenFreeMap
        interactive={false}
        center={routeMapCenter}
        zoom={routeMapZoom}
        fallback={<PreviewMap />}
      />
      {pin && (
        <Svg pointerEvents="none" style={StyleSheet.absoluteFill} width="100%" height="100%" viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice">
          <Path d="M180 209C151 176 152 145 180 145C208 145 209 176 180 209Z" fill={colors.ink} />
          <Circle cx={180} cy={166} r={8} fill={colors.surface} />
        </Svg>
      )}
    </>
  );
}
