import { useCallback, useMemo, useState } from 'react';
import { Modal, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import Svg, { Circle, Path } from 'react-native-svg';
import type { PreviewRoute } from '@/api/planning';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { JourneyPlan } from '@/features/journey/journey-plan';
import { colors } from '@/theme';
import { buildJourneySteps, type JourneyStep } from '@/api/journey';
import { HomeMap } from '@/features/home/home-map';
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
  const steps = useMemo(() => buildJourneySteps(route, { origin, destination: { name: destination } }),
    [route, origin, destination]);
  const map = useMemo(() => size && journeyMap(steps, 0, origin, undefined, 'scheduled', size.width, size.height),
    [steps, origin, size]);

  return (
    <>
      <View style={StyleSheet.absoluteFill} onLayout={({ nativeEvent: { layout: { width, height } } }) => {
        if (width && height && (width !== size?.width || height !== size.height)) setSize({ width, height });
      }}>
        {map && <HomeMap interactive={false} center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} />}
        <FeedbackPressable accessibilityRole="button" accessibilityLabel="Expand route map"
          onPress={() => setExpanded(true)} style={styles.expand}>
          <View style={styles.circle}><Icon name="expand" size={22} /></View>
        </FeedbackPressable>
      </View>
      {expanded && <FullScreenRoute steps={steps} origin={origin} close={() => setExpanded(false)} />}
    </>
  );
}

function FullScreenRoute({ steps, origin, close }: { steps: JourneyStep[]; origin: string; close: () => void }) {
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
    <Modal presentationStyle="fullScreen" animationType={reducedMotion === false ? 'fade' : 'none'}
      onRequestClose={close} statusBarTranslucent>
      <View style={styles.screen} accessibilityViewIsModal onAccessibilityEscape={close}>
        <HomeMap center={map.center} zoom={map.zoom} route={map.route} stops={map.markers}
          animateCamera={reducedMotion === false} recenterKey={recenterKey} />
        <View style={[styles.banner, { top, maxHeight: available, left: insets.left + 15, right: insets.right + 15 }]}>
          <JourneyPlan preview steps={steps} currentStepIndex={0} onBrowse={browse} onHeight={setCardHeight} />
        </View>
        <View pointerEvents="box-none" style={[styles.actions, { bottom, left: insets.left + 15, right: insets.right + 15 }]}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Close route map" onPress={close} style={styles.circle}>
            <Icon name="close" size={24} />
          </FeedbackPressable>
          <Text pointerEvents="none" style={styles.label}>Sample route</Text>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Show whole route"
            onPress={() => { setOverview(true); setRecenterKey((key) => key + 1); }} style={styles.circle}>
            <Icon name="locate" size={26} />
          </FeedbackPressable>
        </View>
      </View>
    </Modal>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  expand: { ...StyleSheet.absoluteFill, alignItems: 'flex-end', padding: 10 },
  banner: { position: 'absolute', alignSelf: 'center', maxWidth: 480, marginHorizontal: 'auto' },
  actions: { position: 'absolute', flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.surface, boxShadow: '0px 4px 14px #15221930' },
  label: { backgroundColor: colors.surface, paddingHorizontal: 12, paddingVertical: 7, borderRadius: 16,
    color: colors.ink, fontWeight: '600', fontSize: 12 },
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
          <Path d="M180 209C151 176 152 145 180 145C208 145 209 176 180 209Z" fill="#202020" />
          <Circle cx={180} cy={166} r={8} fill="#fff" />
        </Svg>
      )}
    </>
  );
}
