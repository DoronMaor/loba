import { CloseButton } from '@/components/ui/close-button';
import { MapOrientationButton, useMapOrientation } from '@/features/home/components/map-orientation-button';
import { useCallback, useMemo, useRef, useState } from 'react';
import { restoreMapFocus } from '../../home/lib/restore-map-focus';
import type { ComponentRef } from 'react';
import { Modal, Platform, Pressable, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import type { PreviewRoute } from '@/services/planning/planning';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { Icon } from '@/components/icons/icon';
import { playHaptic } from '@/components/ui/selection-feedback';
import { RideDetailsChevron } from '@/features/home/components/map-navigation';
import { JourneyPlan } from '@/features/journey/components/journey-plan';
import { rideIcon } from '@/features/journey/lib/ride-guidance';
import { themedStyles, useTheme } from '@/theme/index';
import { buildJourneySteps, type JourneyStep } from '@/services/journey/journey';
import { HomeMap } from '@/features/home/components/home-map';
import { MapAttribution } from '@/features/home/components/map-attribution';
import { journeyMap } from '@/features/journey/lib/ride-guidance';
import { routeMapCenter, routeMapZoom } from '@/services/transit/route-map';

export function JourneyMapPreview({ route, origin, destination }: {
  route: PreviewRoute;
  origin: string;
  destination: string;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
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

  return (
    <>
      <Pressable ref={opener} accessibilityRole="button" accessibilityLabel={t('View route map','הצגת מפת המסלול')}
        accessibilityState={{ expanded }} onPress={() => { playHaptic('light'); setExpanded(true); }}
        style={({pressed}) => [styles.mapButton, pressed && {opacity: 0.7}]}>
        <Icon name="map" size={23} color={colors.ink} />
      </Pressable>
      <Modal backdropColor={colors.mapBg} visible={expanded} presentationStyle="fullScreen"
        animationType={reducedMotion === false ? 'slide' : 'none'}
        onDismiss={Platform.OS === 'ios' ? restoreFocus : undefined} onRequestClose={close} statusBarTranslucent>
        <FullScreenRoute steps={steps} origin={origin} visible={expanded} close={close} />
      </Modal>
    </>
  );
}

function FullScreenRoute({ steps, origin, visible, close }: { steps: JourneyStep[]; origin: string; visible: boolean; close: () => void }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const { width, height } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const [cardHeight, setCardHeight] = useState(83);
  const [barHeight, setBarHeight] = useState(68);
  const [itineraryExpanded, setItineraryExpanded] = useState(false);
  const [selected, setSelected] = useState(0);
  const [overview, setOverview] = useState(true);
  const browse = useCallback((index: number) => { setSelected(index); setOverview(false); }, []);
  const [recenterKey, setRecenterKey] = useState(0);
  const top = insets.top + 12;
  const bottom = Math.max(insets.bottom + 8, 16);
  const dockTopOffset = bottom + barHeight + 8;
  const available = height - top - dockTopOffset - 12;
  const orientation = useMapOrientation();
  const map = useMemo(() => journeyMap(steps, selected, origin, undefined, 'scheduled', width,
    available - cardHeight, overview ? undefined : selected), [steps, origin, width, available, cardHeight, selected, overview]);
  const activeStep = steps[selected];

  return (
    <View testID="expanded-route-map" style={styles.screen} accessibilityViewIsModal onAccessibilityEscape={close}>
      {visible ? <HomeMap fullScreenSurface center={map.center} zoom={map.zoom} route={map.route} stops={map.markers}
        onMapRotated={orientation.onMapRotated} northResetKey={orientation.northResetKey}
        animateCamera={reducedMotion === false} recenterKey={recenterKey} /> : null}
      <MapAttribution style={[styles.fullAttribution, { top, start: insets.left + 16 }]} />
      {itineraryExpanded && (
        <Pressable accessible={false} importantForAccessibility="no"
          style={styles.itineraryBackdrop} onPress={() => setItineraryExpanded(false)} />
      )}
      <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth}
        label={t('Show whole route','הצגת המסלול המלא')}
        onRecenter={() => { playHaptic('light'); setOverview(true); setRecenterKey(key => key + 1); }}
        style={[styles.recenterButton, { bottom: dockTopOffset + cardHeight + 8 }]} />
      <View style={[styles.banner, { bottom: dockTopOffset, maxHeight: Math.max(cardHeight, available), start: insets.left + 16, end: insets.right + 16 }]}>
        <JourneyPlan
          preview
          expanded={itineraryExpanded}
          onExpandedChange={setItineraryExpanded}
          steps={steps}
          currentStepIndex={0}
          onBrowse={browse}
          onHeight={setCardHeight}
        />
      </View>
      <View
        pointerEvents="box-none"
        onLayout={({ nativeEvent }) => setBarHeight(nativeEvent.layout.height)}
        style={[styles.dockRow, { bottom, start: insets.left + 16, end: insets.right + 16 }]}
      >
        <CloseButton
          accessibilityLabel={t('Close route map', 'סגירת מפת המסלול')}
          onPress={close} />
        <FeedbackPressable
          accessibilityRole="button"
          accessibilityState={{ expanded: itineraryExpanded }}
          accessibilityLiveRegion="polite"
          onPress={() => { playHaptic('selection'); setItineraryExpanded(open => !open); }}
          style={styles.stepsPill}
        >
          <Icon name={activeStep ? rideIcon(activeStep) : 'plus'} size={20} strokeWidth={2.1} color={colors.ink} />
          <Text maxFontSizeMultiplier={1.25} style={styles.stepsLabel}>
            {t('All steps', 'כל השלבים')}
          </Text>
          <RideDetailsChevron visible expanded={!itineraryExpanded} />
        </FeedbackPressable>
      </View>
    </View>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  mapButton: { width: 44, height: 44, alignItems: 'center', justifyContent: 'center' },
  fullAttribution: { position: 'absolute' },
  banner: { position: 'absolute', zIndex: 4 },
  itineraryBackdrop: { ...StyleSheet.absoluteFill, zIndex: 3 },
  recenterButton: { position: 'absolute', end: 16 },
  dockRow: { position: 'absolute', zIndex: 10, flexDirection: 'row', alignItems: 'center', justifyContent: 'center', gap: 10 },
  stepsPill: { flexShrink: 1, minHeight: 44, paddingHorizontal: 16, borderRadius: 24, borderWidth: 1, borderColor: colors.glassBorder,
    backgroundColor: colors.glassSurface, flexDirection: 'row', alignItems: 'center', gap: 6, boxShadow: `0px 4px 14px ${colors.shadow}` },
  stepsLabel: { flexShrink: 1, fontSize: 15, fontWeight: '700', color: colors.ink },
}));

export function RouteMapPreview({center = routeMapCenter, zoom = routeMapZoom}: {center?: [number,number]; zoom?: number} = {}) {
  return <HomeMap center={center} zoom={zoom} />;
}
