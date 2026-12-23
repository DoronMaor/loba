import { typeSize, typeWeight } from '@/theme/typography';
import { savedPlaceLabels, savedPlaceSlots, type SavedPlaces, type SavedPlaceSlot } from '@/api/saved-place-store';
import { Icon } from '@/components/icon';
import { rideChipHeight, rideChipTopInset, rideChipTouchSize } from './ride-chip-metrics';
import { ExpandableRideChip } from './expandable-ride-chip';
import { SelectionOption } from '@/components/selection-option';
import { buttons, colors, radii, typography } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RideNavigationMark } from './ride-navigation-mark';

export function PlanningViewport({ children, neutral = false }: { children: ReactNode; neutral?: boolean }) {
  return <View style={[styles.viewport, neutral && { backgroundColor: colors.bgNeutral }]}>{children}</View>;
}

export function PlanningTop({ children, inline = false, style }: { children: ReactNode; inline?: boolean; style?: StyleProp<ViewStyle> }) {
  const { top } = useSafeAreaInsets();
  return <View style={[styles.top, { top: inline ? undefined : top + 16 }, inline && styles.inlineTop, inline && { marginTop: top + 3 }, style]}>{children}</View>;
}

export function PlanningButton({ label, onPress, disabled, busy, showNavigationMark }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; showNavigationMark?: boolean;
}) {
  return (
    <FeedbackPressable accessibilityRole="button" onPress={onPress} disabled={disabled} accessibilityState={{ disabled, busy }}
      style={[styles.button, showNavigationMark && styles.navigationButton, disabled && styles.disabledButton]}>
      {showNavigationMark && <RideNavigationMark color={disabled ? colors.inkMuted : colors.brandGreen} />}
      <Text style={[styles.buttonText, disabled && styles.disabledButtonText]}>{label}</Text>
    </FeedbackPressable>
  );
}

export function SavedPlaceShortcuts({ field, saved, retry, selectedId, activeSlot, choose, setup, iconOnly = false }: {
  field: 'origin' | 'destination';
  saved?: SavedPlaces;
  retry?: () => void;
  selectedId?: string;
  activeSlot?: SavedPlaceSlot;
  choose: (slot: SavedPlaceSlot) => void;
  setup: (slot: SavedPlaceSlot) => void;
  iconOnly?: boolean;
}) {
  const fieldName = field === 'origin' ? 'starting point' : 'destination';

  const choices = savedPlaceSlots.map((slot) => {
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
    if (iconOnly) return <ExpandableRideChip key={slot} testID={targetId} surfaceID={targetId + '-surface'}
      active={!!place && activeSlot === slot} dashed={!place} label={label}
      accessibilityLabel={place ? `Use ${label} for ${fieldName}: ${place.name}` : `Set ${label} for ${fieldName}`}
      onPress={() => place ? choose(slot) : setup(slot)}>{color => <Icon name={slot} size={15} color={color} />}</ExpandableRideChip>;
    if (!place) return (
      <FeedbackPressable key={slot} testID={targetId} accessibilityRole="button"
        accessibilityLabel={`Set ${label}`}
        onPress={() => setup(slot)} style={styles.unset}>
        <Icon name={slot} size={21} color={colors.inkMuted} />
        <Text style={styles.unsetLabel}>{label}</Text>
      </FeedbackPressable>
    );
    return (
      <SelectionOption key={slot} testID={targetId} selected={activeSlot === slot || selectedId === place.id}
        accessibilityLabel={`Use ${label} for ${fieldName}: ${place.name}`}
        style={styles.pickerChoice}

        onPress={() => choose(slot)}>
        {(color) => <>
          <Icon name={slot} size={21} color={color} />
          <Text numberOfLines={1} style={[styles.savedLabel, { color }]}>{label}</Text>
        </>}
      </SelectionOption>
    );
  });
  // The three form chips must be siblings in a single wrapping and animating row.
  return iconOnly ? <>{choices}</> : <View style={styles.pickerChoices}>{choices}</View>;
}

const styles = StyleSheet.create({
  iconTarget: { width: rideChipTouchSize, height: rideChipTouchSize, alignItems: 'center', justifyContent: 'flex-start', paddingTop: rideChipTopInset },
  iconSurface: { width: rideChipHeight, height: rideChipHeight, borderRadius: rideChipHeight / 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.surfaceMuted },
  pickerChoices: { flexDirection: 'row', gap: 10 },
  pickerChoice: { flex: 1, flexDirection: 'row', justifyContent: 'flex-start', gap: 9, paddingHorizontal: 12, minHeight: 52, borderRadius: 14 },
  unset: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, minHeight: 52,
    borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.controlBorder },
  unsetLabel: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  savedLabel: { color: colors.ink, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  viewport: { width: '100%', maxWidth: 480, flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  top: { position: 'absolute', zIndex: 1, alignSelf: 'center', width: '92%', flexDirection: 'row', alignItems: 'center', borderRadius: radii.lg, backgroundColor: colors.surface, minHeight: 50, paddingHorizontal: 14, gap: 10 },
  inlineTop: { position: 'relative', minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
  button: buttons.primary,
  navigationButton: { flexDirection: 'row', gap: 9 },
  buttonText: typography.buttonLabel,
  disabledButton: { backgroundColor: colors.surfaceMuted, borderWidth: 1, borderColor: colors.borderSoft },
  disabledButtonText: { color: colors.inkMuted },
});
