import { typeSize, typeWeight } from '@/theme/typography';
import { savedPlaceSlots, type SavedPlaces, type SavedPlaceSlot } from '@/services/places/saved-place-store';
import { Icon } from '@/components/icons/icon';
import { rideChipHeight, rideChipTopInset, rideChipTouchSize } from '../lib/ride-chip-metrics';
import { ExpandableRideChip } from './expandable-ride-chip';
import { SelectionGroup, SelectionOption } from '@/components/ui/selection-option';
import { useTheme, themedStyles } from '@/theme/index';
import { fieldLabel, savedLabel } from '../lib/planning-labels';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import type { ReactNode } from 'react';
import { StyleSheet, View, type StyleProp, type ViewStyle } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { RideNavigationMark } from './ride-navigation-mark';

export function PlanningViewport({ children, neutral = false }: { children: ReactNode; neutral?: boolean }) {
  const { atlas } = useTheme();
  const styles = useStyles();
  return <View style={[styles.viewport, neutral && { backgroundColor: atlas.paper }]}>{children}</View>;
}

export function PlanningTop({ children, inline = false, style }: { children: ReactNode; inline?: boolean; style?: StyleProp<ViewStyle> }) {
  const styles = useStyles();
  const { top } = useSafeAreaInsets();
  return <View style={[styles.top, { top: inline ? undefined : top + 16 }, inline && styles.inlineTop, inline && { marginTop: top + 3 }, style]}>{children}</View>;
}

export function PlanningButton({ label, onPress, disabled, busy, showNavigationMark }: {
  label: string; onPress: () => void; disabled?: boolean; busy?: boolean; showNavigationMark?: boolean;
}) {
  const { colors, atlas } = useTheme();
  return (
    <AtlasAction onPress={onPress} busy={busy} disabled={disabled} label={label}
      leading={showNavigationMark ? <RideNavigationMark color={disabled ? colors.inkMuted : atlas.onAction} /> : undefined} />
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
  const { colors } = useTheme();
  const styles = useStyles();
  const fieldName = fieldLabel(field);
  const selectedSlots = savedPlaceSlots.filter(slot => {
    const place = saved?.[slot];
    return !!place && (activeSlot === slot || selectedId === place.id);
  });
  const groupValue = selectedSlots.length === 1 ? selectedSlots[0] : undefined;

  const choices = savedPlaceSlots.map((slot) => {
    const label = savedLabel(slot);
    if (!saved) {
      const surface = <View style={iconOnly ? styles.iconSurface : undefined}>
        <Icon name={slot} size={iconOnly ? 15 : 21} color={colors.inkMuted} />
      </View>;
      const style = iconOnly ? styles.iconTarget : styles.pickerChoice;
      return retry ? (
        <FeedbackPressable key={slot} style={style} accessibilityRole="button"
          accessibilityLabel={t(`Retry loading ${label}`,`ניסיון נוסף לטעינת ${label}`)} onPress={retry}>{surface}</FeedbackPressable>
      ) : <View key={slot} style={style} accessible accessibilityState={{ busy: true }}
        accessibilityLabel={t(`Loading ${label}`,`בטעינת ${label}`)}>{surface}</View>;
    }
    const place = saved[slot];
    const targetId = field + (place ? '-' : '-unset-') + slot;
    if (iconOnly) return <ExpandableRideChip key={slot} testID={targetId} surfaceID={targetId + '-surface'}
      active={!!place && activeSlot === slot} dashed={!place} label={label}
      accessibilityLabel={place ? t(`Use ${label} for ${fieldName}: ${place.name}`,`${label} בתור ${fieldName}: ${place.name}`) : t(`Set ${label} for ${fieldName}`,`הגדרת ${label} בתור ${fieldName}`)}
      onPress={() => place ? choose(slot) : setup(slot)}>{color => <Icon name={slot} size={15} color={color} />}</ExpandableRideChip>;
    if (!place) return (
      <FeedbackPressable key={slot} testID={targetId} accessibilityRole="button"
        accessibilityLabel={t(`Set ${label}`,`הגדרת ${label}`)}
        onPress={() => setup(slot)} style={styles.unset}>
        <Icon name={slot} size={21} color={colors.inkMuted} />
        <Text style={styles.unsetLabel}>{label}</Text>
      </FeedbackPressable>
    );
    return (
      <SelectionOption key={slot} optionKey={selectedSlots.length <= 1 ? slot : undefined} testID={targetId} selected={activeSlot === slot || selectedId === place.id}
        accessibilityLabel={t(`Use ${label} for ${fieldName}: ${place.name}`,`${label} בתור ${fieldName}: ${place.name}`)}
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
  return iconOnly ? <>{choices}</> : <SelectionGroup value={groupValue} style={styles.pickerChoices}>{choices}</SelectionGroup>;
}

const useStyles = themedStyles(({ colors, atlas }) => StyleSheet.create({
  iconTarget: { width: 32, height: rideChipTouchSize, alignItems: 'center', justifyContent: 'flex-start', paddingTop: rideChipTopInset },
  iconSurface: { width: rideChipHeight, height: rideChipHeight, borderRadius: rideChipHeight / 2,
    alignItems: 'center', justifyContent: 'center', backgroundColor: colors.bg, borderWidth: 1, borderColor: colors.surfaceMuted },
  pickerChoices: { flexDirection: 'row', gap: 10 },
  pickerChoice: { flex: 1, flexDirection: 'row', justifyContent: 'flex-start', gap: 9, paddingHorizontal: 12, minHeight: 52, borderRadius: 14 },
  unset: { flex: 1, flexDirection: 'row', alignItems: 'center', gap: 9, paddingHorizontal: 12, minHeight: 52,
    borderRadius: 14, borderWidth: 1, borderStyle: 'dashed', borderColor: colors.controlBorder },
  unsetLabel: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  savedLabel: { color: colors.ink, fontWeight: typeWeight.bold, fontSize: typeSize.label },
  top: { position: 'absolute', zIndex:1, start:atlas.gutter, flexDirection:'row', alignItems:'center' },
  viewport: { width: '100%', maxWidth: 480, flex: 1, alignSelf: 'center', backgroundColor: colors.mapBg },
  inlineTop: { position: 'relative', minHeight: 46, borderWidth: 1, borderColor: colors.border, borderRadius: 16 },
}));
