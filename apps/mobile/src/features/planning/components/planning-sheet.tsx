import { atlasCopy as t } from '@/i18n/interface-locale';
import { atlas } from '@/theme/index';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { restingSheetHeight, type PlanningSheetProps } from '../lib/planning-sheet-props';

export function PlanningSheet({ open = true, handleOnlyDrag = false, contentPanning, height, dismissLabel, onDismiss, children }: PlanningSheetProps) {
  const { top } = useSafeAreaInsets();
  const sheet = useRef<BottomSheet>(null);
  const backAction = useRef<(() => boolean) | null>(null);
  const [expanded, setExpanded] = useState(false);
  const snapPoints = useMemo(() => [restingSheetHeight(height), '100%'], [height]);
  const renderHandle = useCallback(() => (
    <Pressable accessibilityRole="button" accessibilityState={{ expanded }}
      accessibilityLabel={expanded ? t('Make sheet smaller', 'הקטנת החלונית') : t('Expand sheet', 'הרחבת החלונית')}
      accessibilityActions={[{ name: 'increment' }, { name: 'decrement' }]}
      onAccessibilityAction={({ nativeEvent }) => setExpanded(nativeEvent.actionName === 'increment')}
      onPress={() => setExpanded(value => !value)} style={styles.dragHandle}>
      <View style={styles.grabber} />
    </Pressable>
  ), [expanded]);
  const dismiss = useCallback(() => sheet.current?.close(), []);
  const handleBack = useCallback(() => {
    if (!backAction.current?.()) {
      if (expanded) setExpanded(false);
      else dismiss();
    }
    return true;
  }, [dismiss, expanded]);
  const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.22} accessible={false}>
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityRole="button" accessibilityLabel={dismissLabel} />
    </BottomSheetBackdrop>
  ), [dismiss, dismissLabel]);

  useFocusEffect(useCallback(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => back.remove();
  }, [handleBack, open]));

  return (
    <View
      style={styles.overlay}
      pointerEvents={open ? 'auto' : 'none'}
      accessibilityViewIsModal={open}
      accessibilityElementsHidden={!open}
      importantForAccessibility={open ? 'auto' : 'no-hide-descendants'}
      onAccessibilityEscape={handleBack}
    >
      <BottomSheet
        ref={sheet}
        index={open ? (expanded ? 1 : 0) : -1}
        snapPoints={snapPoints}
        // Leave the handle below the Android status bar/cutout at the full snap.
        topInset={top}
        handleComponent={renderHandle}
        onChange={index => { if (index >= 0) setExpanded(index === 1); }}
        enableDynamicSizing={false}
        enablePanDownToClose
        // Changing this prop remounts BottomSheetContent's entire child tree.
        // Keep drag on the handle in New Ride; content owns its taps and map pans.
        enableContentPanningGesture={contentPanning ?? !handleOnlyDrag}
        backdropComponent={renderBackdrop}
        backgroundStyle={styles.background}
        // Release Home as soon as a New Ride dismissal starts so a tap can reopen it.
        onAnimate={open && handleOnlyDrag ? (_fromIndex, toIndex) => {
          if (toIndex === -1) onDismiss();
        } : undefined}
        onClose={open && !handleOnlyDrag ? onDismiss : undefined}
      >
        {children({ dismiss, setExpanded, backAction, nativeSheet: true })}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  dragHandle: { minHeight: 48, alignItems: 'center', justifyContent: 'center' },
  grabber: { width: 32, height: 4, borderRadius: 2, backgroundColor: atlas.muted },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 6 },
  background: { backgroundColor: atlas.paper, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
});
