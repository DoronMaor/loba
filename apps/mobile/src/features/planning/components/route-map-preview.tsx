import { MapOrientationButton, useMapOrientation } from '@/features/home/components/map-orientation-button';
import { useCallback, useMemo, useRef, useState } from 'react';
import { restoreMapFocus } from '../../home/lib/restore-map-focus';
import type { ComponentRef } from 'react';
import { Modal, Platform, Pressable, StyleSheet, useWindowDimensions, View } from 'react-native';
import type { PreviewRoute } from '@/services/planning/planning';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { Icon } from '@/components/icons/icon';
import { JourneyPlan } from '@/features/journey/components/journey-plan';
import { colors } from '@/theme/index';
import { buildJourneySteps, type JourneyStep } from '@/services/journey/journey';
import { HomeMap, MapFallback } from '@/features/home/components/home-map';
import { journeyMap } from '@/features/journey/lib/ride-guidance';
import { routeMapCenter, routeMapZoom } from '@/services/transit/route-map';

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
        {map && !expanded && <HomeMap center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} />}
        <Pressable ref={opener} accessibilityRole="button" accessibilityLabel={t('Expand route map','הגדלת מפת המסלול')}
          onPress={() => setExpanded(true)} style={({pressed}) => [styles.expand, pressed && {opacity:0.8}]}>
          <View style={styles.circle}><Icon name="expand" size={22} /></View>
        </Pressable>
      </View>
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
  const top = insets.top + 68;
  const bottom = Math.max(insets.bottom + 16, 24);
  const available = height - top - bottom - 60;
  const orientation = useMapOrientation();
  const map = useMemo(() => journeyMap(steps, selected, origin, undefined, 'scheduled', width,
    available - cardHeight, overview ? undefined : selected), [steps, origin, width, available, cardHeight, selected, overview]);

  return (
    <View style={styles.screen} accessibilityViewIsModal onAccessibilityEscape={close}>
      {visible ? <HomeMap fullScreenSurface center={map.center} zoom={map.zoom} route={map.route} stops={map.markers}
        onMapRotated={orientation.onMapRotated} northResetKey={orientation.northResetKey}
        animateCamera={reducedMotion === false} recenterKey={recenterKey} /> :
        <MapFallback center={map.center} zoom={map.zoom} route={map.route} stops={map.markers} />}
      <View style={[styles.banner, { top, maxHeight: available, left: insets.left + 15, right: insets.right + 15 }]}>
        <JourneyPlan preview steps={steps} currentStepIndex={0} onBrowse={browse} onHeight={setCardHeight} />
      </View>
      <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Close route map','סגירת מפת המסלול')} onPress={close}
        style={[styles.circle, styles.closeButton, { top: insets.top + 12 }]}>
        <Icon name="close" size={22} color={colors.ink} />
      </FeedbackPressable>
      <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth}
        label={t('Show whole route','הצגת המסלול המלא')}
        onRecenter={() => { setOverview(true); setRecenterKey(key => key + 1); }}
        style={[styles.recenterButton, {bottom}]} />
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  expand: { position: 'absolute', top: 10, end: 10 },
  banner: { position: 'absolute', alignSelf: 'center', maxWidth: 480, marginHorizontal: 'auto' },
  closeButton: { position: 'absolute', end: 16 },
  recenterButton: { position: 'absolute', end: 16 },
  circle: { width: 48, height: 48, borderRadius: 24, alignItems: 'center', justifyContent: 'center',
    backgroundColor: colors.glassSurface, borderWidth: 1, borderColor: colors.glassBorder, boxShadow: `0px 4px 14px ${colors.shadow}` },
});

export function RouteMapPreview({center = routeMapCenter, zoom = routeMapZoom}: {center?: [number,number]; zoom?: number} = {}) {
  return <HomeMap center={center} zoom={zoom} />;
}
