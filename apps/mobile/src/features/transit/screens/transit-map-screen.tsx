import { atlasCopy as t } from '@/components/ui/fold-atlas';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { radii, spacing, themedStyles, useTheme } from '@/theme/index';
import type { MapStop } from '@/features/home/lib/open-free-map-config';
import { startTransition, useCallback, useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { MapAttribution } from '@/features/home/components/map-attribution';
import { useTransitSheet, useTransitSheetGesture } from '../hooks/use-transit-sheet';
import { BackButton } from '@/components/ui/back-button';
import { playHaptic } from '@/components/ui/selection-feedback';
import { FavoriteMapButton } from '../components/map-actions';
import Animated from 'react-native-reanimated';
import { GestureDetector } from 'react-native-gesture-handler';
import { Screen } from '@/components/ui/screen';
import { Icon } from '@/components/icons/icon';
import { MapOrientationButton, useMapOrientation } from '@/features/home/components/map-orientation-button';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { GhostMapSurface } from '@/components/ui/ghost-loader';
import { DetailHomeMap, useTransitDetail } from '../hooks/transit-detail-context';

export function TransitMapScreen({ children, map, heading, sheet, orientation, kind, favorite, onFavorite, onFit, onLocation, onBack }: {
  children: ReactNode;
  map: ReactNode;
  heading: ReactNode;
  sheet: ReturnType<typeof useTransitSheet>;
  orientation: ReturnType<typeof useMapOrientation>;
  kind: 'line' | 'stop';
  favorite: boolean;
  onFavorite: () => void;
  onFit?: () => void;
  onLocation?: () => void;
  onBack?: () => void;
}) {
  const styles = useStyles();
  const { colors } = useTheme();
  const { top } = useSafeAreaInsets();
  const { focus, setFocus, translation, height } = sheet;
  const detail = useTransitDetail();
  const sharedMap = !!detail;
  const gesture = useTransitSheetGesture(sheet, detail?.active ?? true);
  const expandLabel = kind === 'line' ? t('Expand stops','הרחבת רשימת התחנות') : t('Expand station board','הרחבת לוח התחנה');
  return (
    <Screen variant="floating" scroll={false} showBack={false} backFallback="/search" mapBehind={sharedMap}
      contentStyle={[styles.content, sharedMap && styles.mapBehind]}>
      <View pointerEvents="box-none" style={[styles.map, sharedMap && styles.mapBehind]}>
        {map}
        <View pointerEvents="box-none" style={[styles.toolbar, { top: top + spacing.xs }]}>
          <BackButton floating={false} fallbackHref="/search" onPress={onBack} style={styles.mapButton} />
          <FavoriteMapButton kind={kind} favorite={favorite} onPress={onFavorite} />
        </View>
        <View pointerEvents="box-none" style={[styles.compassOverlay, {top: top + spacing.xs + 56}]}>
          <MapOrientationButton rotated={orientation.rotated} pointNorth={orientation.pointNorth} />
        </View>
        {focus !== 'stops' && onFit && (
          <Animated.View pointerEvents="box-none" style={[styles.mapActions, { bottom: height + spacing.md }, translation]}>
            <FeedbackPressable accessibilityRole="button" accessibilityLabel={kind === 'line' ? t('Fit route','הצגת המסלול המלא') : t('Center station','מרכוז התחנה')}
              onPress={() => { playHaptic('light'); onFit(); }} style={styles.mapButton}>
              <Icon name="fit" size={20} color={colors.ink} />
            </FeedbackPressable>
            <MapOrientationButton rotated={false} pointNorth={orientation.pointNorth}
              onRecenter={onLocation} label={t('My location','המיקום שלי')} />
          </Animated.View>
        )}
      </View>
      <Animated.View style={[styles.sheet, translation]} testID={kind + "-sheet"}>
        <GestureDetector gesture={gesture}>
          <View collapsable={false}>
            <FeedbackPressable accessibilityRole="button"
              accessibilityLabel={focus === 'balanced' ? expandLabel : t('Restore split view','חזרה לתצוגה משולבת')}
              accessibilityHint={focus !== 'map' ? t('Long press to show more of the map','לחיצה ארוכה להגדלת שטח המפה') : undefined}
              onLongPress={focus !== 'map' ? () => setFocus('map') : undefined}
              onPress={() => setFocus(focus === 'balanced' ? 'stops' : 'balanced')} style={styles.handle}>
              <View style={styles.grip} />
            </FeedbackPressable>
            <View style={styles.headingRow}>
              {heading}
            </View>
          </View>
        </GestureDetector>
        {children}
      </Animated.View>
    </Screen>
  );
}

export function StationMapScreen({ children, station, favorite, onFavorite, heading, onBack }: {
  children: ReactNode;
  heading: ReactNode;
  station: MapStop;
  favorite: boolean;
  onFavorite: () => void;
  onBack?: () => void;
}) {
  const styles = useStyles();
  const ownSheet = useTransitSheet();
  const detail = useTransitDetail();
  const sheet = detail?.sheet ?? ownSheet;
  const active = detail?.active ?? true;
  const orientation = useMapOrientation();
  const { top, left } = useSafeAreaInsets();
  const [recenterKey, setRecenterKey] = useState(0);
  const [mountMap, setMountMap] = useState(false);
  const [mapReady, setMapReady] = useState(false);
  const onMapReady = useCallback(() => setMapReady(true), []);
  useEffect(() => {
    startTransition(() => setMountMap(true));
  }, []);
  useEffect(() => {
    if (!active) setMapReady(false);
  }, [active]);
  return (
    <TransitMapScreen kind="stop" sheet={sheet} orientation={orientation} heading={heading}
      favorite={favorite} onFavorite={onFavorite} onBack={onBack} onFit={() => setRecenterKey(key => key + 1)}
      map={active && <>
        {mountMap && <DetailHomeMap center={station.coordinates} stops={[station]} selectedStopId={station.id} attribution={false}
          recenterKey={recenterKey} onMapRotated={orientation.onMapRotated} northResetKey={orientation.northResetKey}
          onMapReady={onMapReady}
          contentInset={{top: 0, left: 0, right: 0, bottom: sheet.height - sheet.target}} />}
        {!mapReady && <GhostMapSurface accessibilityLabel={t('Loading map…','המפה בטעינה…')} />}
        {mapReady && <MapAttribution style={{position: 'absolute', top: top + spacing.xs + 52, start: 16 + left}} />}
      </>}>
      <ScrollView contentContainerStyle={[styles.board, {paddingBottom: sheet.target + sheet.bottom + spacing.md}]}>
        {children}
      </ScrollView>
    </TransitMapScreen>
  );
}

export function TransitTabs<T extends string>({ labels, value, select }: { labels: readonly T[]; value: T; select: (value: T) => void }) {
  const localized: Record<string,string> = { Arrivals:t('Arrivals','הגעות'), Timetable:t('Timetable','לוח זמנים'), Stops:t('Stops','תחנות'), Departures:t('Departures','יציאות') };
  return (
    <SegmentedControl<T> role="tab" value={value}
      options={labels.map(key => ({value: key, label: localized[key] ?? key}))}
      onChange={next => {
        if (value === next) return;
        select(next);
      }} />
  );
}

const useStyles = themedStyles(({ colors, buttons, atlas }) => StyleSheet.create({
  board: { paddingHorizontal: atlas.gutter, paddingTop: atlas.rowGap, gap: atlas.rowGap },
  content: { paddingHorizontal: 0, paddingTop: 0, paddingBottom: 0, overflow: 'hidden', backgroundColor: atlas.paper, gap: 0 },
  sheet: { ...StyleSheet.absoluteFill, backgroundColor: atlas.paper, borderTopStartRadius: 24, borderTopEndRadius: 24, overflow: 'hidden', boxShadow: `0px -3px 12px ${colors.shadowLight}` },
  handle: { height: 44, alignItems: 'center', justifyContent: 'center' },
  grip: { width: 42, height: 5, borderRadius: radii.pill, backgroundColor: colors.inkSubtle },
  toolbar: { position: 'absolute', start: spacing.md, end: spacing.md, flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  map: { ...StyleSheet.absoluteFill, overflow: 'hidden', backgroundColor: colors.mapBg },
  mapBehind: { backgroundColor: 'transparent' },
  mapActions: { position: 'absolute', end: spacing.md, gap: spacing.xs },
  compassOverlay: {position: 'absolute', end: spacing.md},
  mapButton: { ...buttons.iconCircle, width: 48, height: 48, borderRadius: radii.pill, backgroundColor: colors.glassSurface, borderWidth: 1, borderColor: colors.glassBorder, paddingEnd: 0, boxShadow: `0px 4px 12px ${colors.shadowLight}` },
  headingRow: { paddingHorizontal: atlas.gutter, paddingBottom: spacing.sm, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: colors.border, flexDirection: 'row', justifyContent: 'space-between', alignItems: 'center', gap: spacing.sm },
}));
