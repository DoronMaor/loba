import { isRail, type TransportMode } from '@/api/transport-mode';
import { buttons, colors, radii, typography } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View, type StyleProp, type ViewStyle } from 'react-native';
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
      {geometry.map((segment) => <Path key={segment.path} d={segment.path} stroke={isRail(segment.kind) ? colors.rail : segment.kind === 'bus' ? colors.bus : colors.inkSubtle} strokeWidth={segment.kind === 'walk' ? 3 : 5} strokeDasharray={segment.kind === 'walk' ? '4 6' : undefined} strokeLinecap="round" strokeLinejoin="round" fill="none" />)}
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

const savedPlaceLabels = ['Home', 'Work'] as const;
export type SavedPlaceLabel = (typeof savedPlaceLabels)[number];

export function SavedPlaceShortcuts({ field, selectedId, onSelect, onCurrentLocation }: {
  field: 'origin' | 'destination';
  selectedId?: string;
  onSelect: (label: SavedPlaceLabel) => void;
  onCurrentLocation?: () => void;
}) {
  return (
    <View style={styles.savedPlaces}>
      {onCurrentLocation && (
        <FeedbackPressable
          accessibilityRole="button"
          accessibilityState={{ selected: selectedId === 'current-location' }}
          style={[styles.savedChip, selectedId === 'current-location' && styles.savedChipSelected]}
          onPress={onCurrentLocation}
        >
          <Text style={[styles.savedLabel, selectedId === 'current-location' && styles.savedLabelSelected]}>Current location</Text>
        </FeedbackPressable>
      )}
      {savedPlaceLabels.map((label) => {
        const selected = selectedId === label.toLowerCase();
        return (
        <FeedbackPressable
          key={label}
          testID={field + '-' + label.toLowerCase()}
          accessibilityRole="button"
          accessibilityLabel={`Set ${field === 'origin' ? 'starting point' : 'destination'} to ${label}`}
          accessibilityState={{ selected }}
          style={[styles.savedChip, selected && styles.savedChipSelected]}
          onPress={() => onSelect(label)}
        >
          <Text style={[styles.savedLabel, selected && styles.savedLabelSelected]}>{label}</Text>
        </FeedbackPressable>
        );
      })}
    </View>
  );
}

const styles = StyleSheet.create({
  savedPlaces: { flexDirection: 'row', flexWrap: 'wrap', gap: 8 },
  savedChip: { minHeight: 36, paddingHorizontal: 12, borderRadius: 18, backgroundColor: colors.surfaceMuted, alignItems: 'center', justifyContent: 'center' },
  savedChipSelected: { backgroundColor: colors.accent },
  savedLabelSelected: { color: colors.white },
  savedLabel: { color: colors.ink, fontWeight: '700', fontSize: 13 },
  viewport: { flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  top: { position: 'absolute', zIndex: 1, alignSelf: 'center', width: '92%', flexDirection: 'row', alignItems: 'center', borderRadius: radii.lg, backgroundColor: colors.surface, minHeight: 50, paddingHorizontal: 14, gap: 10 },
  inlineTop: { position: 'relative', minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
  button: buttons.primary,
  navigationButton: { flexDirection: 'row', gap: 9 },
  buttonText: typography.buttonLabel,
  disabledButton: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderSoft },
  disabledButtonText: { color: colors.inkMuted },
});
