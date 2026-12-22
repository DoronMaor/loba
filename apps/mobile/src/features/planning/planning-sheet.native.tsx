import { useReducedMotion } from '@/animations/motion-preferences';
import { ReduceMotion } from 'react-native-reanimated';
import { colors } from '@/theme';
import { useCallback, useMemo, useRef, useState } from 'react';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { useFocusEffect } from 'expo-router';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, useBottomSheetTimingConfigs, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { restingSheetHeight, type PlanningSheetProps } from './planning-sheet-props';

export function PlanningSheet({ open = true, handleOnlyDrag = false, height, dismissLabel, onDismiss, children }: PlanningSheetProps) {
  const { top } = useSafeAreaInsets();
  const reducedMotion = useReducedMotion();
  const sheet = useRef<BottomSheet>(null);
  const backAction = useRef<(() => boolean) | null>(null);
  const [expanded, setExpanded] = useState(false);
  const snapPoints = useMemo(() => [restingSheetHeight(height), '100%'], [height]);
  const animationConfigs = useBottomSheetTimingConfigs({ duration: 240 });
  const dismiss = useCallback(() => sheet.current?.close(), []);
  const handleBack = useCallback(() => {
    if (!backAction.current?.()) {
      if (handleOnlyDrag && expanded) setExpanded(false);
      else dismiss();
    }
    return true;
  }, [dismiss, expanded, handleOnlyDrag]);
  const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.07} pressBehavior="close">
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
        topInset={handleOnlyDrag ? top : 0}
        handleStyle={handleOnlyDrag ? styles.dragHandle : undefined}
        enableHandlePanningGesture
        onChange={handleOnlyDrag ? index => { if (index >= 0) setExpanded(index === 1); } : undefined}
        overrideReduceMotion={reducedMotion === false ? ReduceMotion.System : ReduceMotion.Always}
        animationConfigs={animationConfigs}
        enableDynamicSizing={false}
        enablePanDownToClose
        // Changing this prop remounts BottomSheetContent’s entire child tree.
        // Keep drag on the handle in New Ride; content owns its taps and map pans.
        enableContentPanningGesture={!handleOnlyDrag}
        keyboardBehavior="extend"
        keyboardBlurBehavior="none"
        backdropComponent={renderBackdrop}
        backgroundStyle={styles.background}
        onClose={open ? onDismiss : undefined}
      >
        {children({ dismiss, setExpanded, backAction, nativeSheet: true })}
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  dragHandle: { minHeight: 48, justifyContent: 'center' },
  overlay: { ...StyleSheet.absoluteFill, zIndex: 6 },
  background: { backgroundColor: colors.bgNeutral, borderTopLeftRadius: 28, borderTopRightRadius: 28 },
});
