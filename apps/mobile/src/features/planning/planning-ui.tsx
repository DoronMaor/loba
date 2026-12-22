import { typeSize, typeWeight } from '@/theme/typography';
import { savedPlaceLabels, savedPlaceSlots, type SavedPlaces, type SavedPlaceSlot } from '@/api/saved-place-store';
import { Icon } from '@/components/icon';
import { rideChipHeight, rideChipTopInset, rideChipTouchSize } from './ride-chip-metrics';
import { SelectionOption } from '@/components/selection-option';
import { transportColors, type TransportMode } from '@/api/transport-mode';
import { buttons, colors, radii, typography } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import type { ReactNode } from 'react';
import { StyleSheet, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import Svg, { Circle, Path, Rect } from 'react-native-svg';
import { RideNavigationMark } from './ride-navigation-mark';

export function PlanningViewport({ children, neutral = false }: { children: ReactNode; neutral?: boolean }) {
  const { width } = useWindowDimensions();
  return <View style={[styles.viewport, { width: Math.min(width, 480) }, neutral && { backgroundColor: colors.bgNeutral }]}>{children}</View>;
}

export function PreviewMap({ geometry = [] }: { geometry?: { path: string; kind: TransportMode | 'walk' }[] }) {
  return (
    <Svg width="100%" height="100%" viewBox="0 0 360 280" preserveAspectRatio="xMidYMid slice">
      <Rect width={360} height={280} fill={colors.mapBg} />
      <Rect x={18} y={65} width={75} height={48} rx={10} fill={colors.park} />
      <Rect x={251} y={192} width={73} height={45} rx={10} fill={colors.park} />
      <Path d="M70 -10L96 290 M288 -20L254 285 M-10 115L370 283 M-10 310L371 99 M173 -10L229 246" stroke={colors.surface} strokeWidth={12} fill="none" />
      <Circle cx={139} cy={197} r={21} fill={colors.locationHalo} />
      <Circle cx={139} cy={197} r={8} fill={colors.brandGreen} stroke={colors.white} strokeWidth={3} />
      {geometry.map((segment) => <Path key={segment.path} d={segment.path} stroke={segment.kind === 'walk' ? colors.inkSubtle : transportColors[segment.kind]} strokeWidth={segment.kind === 'walk' ? 3 : 5} strokeDasharray={segment.kind === 'walk' ? '4 6' : undefined} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
    </Svg>
  );
}

export function PlanningTop({ children, inline = false, style }: { children: ReactNode; inline?: boolean; style?: StyleProp<ViewStyle> }) {
  const { top } = useSafeAreaInsets();
  return <View style={[styles.top, { top: inline ? undefined : top + 16 }, inline && styles.inlineTop, inline && { marginTop: top + 3 }, style]}>{children}</View>;
}

export function PlanningButton({ label, onPress, disabled, showNavigationMark }: {
  label: string; onPress: () => void; disabled?: boolean; showNavigationMark?: boolean;
}) {
  return (
    <FeedbackPressable accessibilityRole="button" onPress={onPress} disabled={disabled}
      style={[styles.button, showNavigationMark && styles.navigationButton, disabled && styles.disabledButton]}>
      {showNavigationMark && <RideNavigationMark color={disabled ? colors.inkMuted : colors.brandGreen} />}
      <Text style={[styles.buttonText, disabled && styles.disabledButtonText]}>{label}</Text>
    </FeedbackPressable>
  );
}

export function SavedPlaceShortcuts({ field, saved, retry, selectedId, choose, setup, iconOnly = false }: {
  field: 'origin' | 'destination';
  saved?: SavedPlaces;
  retry?: () => void;
  selectedId?: string;
  choose: (slot: SavedPlaceSlot) => void;
  setup: (slot: SavedPlaceSlot) => void;
  iconOnly?: boolean;
}) {
  const fieldName = field === 'origin' ? 'starting point' : 'destination';

  return (
    <View style={iconOnly ? styles.iconChoices : styles.pickerChoices}>
      {savedPlaceSlots.map((slot) => {
        const label = savedPlaceLabels[slot];
        if (!saved) {
          const surface = <View style={iconOnly ? styles.iconSurface : undefined}>
            <Icon name={slot} size={iconOnly ? 15 : 21} color={colors.inkMuted} />
          </View>;
          const style = iconOnly ? styles.iconTarget : styles.pickerChoice;
          return retry ? (
            <FeedbackPressable key={slot} style={style} accessibilityRole="button"
              accessibilityLabel={`Retry loading ${label}`} onPress={retry}>{surface}</FeedbackPressable>
          ) : <View key={slot} style={style} accessible accessibilityState={{ busy: true }}
            accessibilityLabel={`Loading ${label}`}>{surface}</View>;
        }
        const place = saved[slot];
        const targetId = field + (place ? '-' : '-unset-') + slot;
        if (!place) return (
          <FeedbackPressable key={slot} testID={targetId} accessibilityRole="button"
            accessibilityLabel={iconOnly ? `Set ${label} for ${fieldName}` : `Set ${label}`}
            onPress={() => setup(slot)} style={iconOnly ? styles.iconTarget : styles.unset}>
            {iconOnly ? (
              <View testID={targetId + '-surface'} pointerEvents="none" style={[styles.iconSurface, styles.unsetIcon]}>
                <Icon name={slot} size={15} color={colors.inkMuted} />
              </View>
            ) : <>
              <Icon name={slot} size={21} color={colors.inkMuted} />
              <Text style={styles.unsetLabel}>{label}</Text>
            </>}
          </FeedbackPressable>
        );
        return (
          <SelectionOption key={slot} testID={targetId} selected={selectedId === place.id}
            accessibilityLabel={`Use ${label} for ${fieldName}: ${place.name}`}
            style={iconOnly ? styles.iconTarget : styles.pickerChoice}
            surfaceStyle={iconOnly ? styles.iconSurface : undefined} surfaceTestID={iconOnly ? targetId + '-surface' : undefined}
            onPress={() => choose(slot)}>
            {(color) => <>
              <Icon name={slot} size={iconOnly ? 15 : 21} color={color} />
              {!iconOnly && <Text numberOfLines={1} style={[styles.savedLabel, { color }]}>{label}</Text>}
            </>}
          </SelectionOption>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  iconChoices: { flexDirection: 'row' },
  iconTarget: { width: rideChipTouchSize, height: rideChipTouchSize, alignItems: 'center', justifyContent: 'flex-start', paddingTop: rideChipTopInset },
  iconSurface: { width: rideChipHeight, height: rideChipHeight, borderRadius: rideChipHeight / 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.surfaceMuted },
  unsetIcon: { borderStyle: 'dashed', borderColor: colors.controlBorder },
  pickerChoices: { flexDirection: 'row', gap: 10 },
  pickerChoice: { flex: 1, flexDirection: 'row', justifyContent: 'flex-start', gap: 9, paddingHorizontal: 12, minHeight: 52, borderRadius: 14 },
  unset: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, minHeight: 52,
    borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.controlBorder },
  unsetLabel: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  savedLabel: { color: colors.ink, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  viewport: { flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  top: { position: 'absolute', zIndex: 1, alignSelf: 'center', width: '92%', flexDirection: 'row', alignItems: 'center', borderRadius: radii.lg, backgroundColor: colors.surface, minHeight: 50, paddingHorizontal: 14, gap: 10 },
  inlineTop: { position: 'relative', minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
  button: buttons.primary,
  navigationButton: { flexDirection: 'row', gap: 9 },
  buttonText: typography.buttonLabel,
  disabledButton: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderSoft },
  disabledButtonText: { color: colors.inkMuted },
});
