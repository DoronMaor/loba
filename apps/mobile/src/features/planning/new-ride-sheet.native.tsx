import { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { BackHandler, Pressable, StyleSheet, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, useBottomSheetTimingConfigs, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { PlanningScreen } from './planning-screen';

export function NewRideSheet({ open = true, height, onDismiss }: { open?: boolean; height: number; onDismiss: () => void }) {
  const sheet = useRef<BottomSheet>(null);
  const backAction = useRef<(() => boolean) | null>(null);
  const [expanded, setExpanded] = useState(false);
  const [session, setSession] = useState(0);
  const snapPoints = useMemo(() => [Math.min(height * 0.8, Math.max(440, height * 0.68)), '100%'], [height]);
  const animationConfigs = useBottomSheetTimingConfigs({ duration: 140 });
  const dismiss = useCallback(() => sheet.current?.close(), []);
  const handleBack = useCallback(() => {
    if (!backAction.current?.()) dismiss();
    return true;
  }, [dismiss]);
  const handleClose = useCallback(() => {
    setExpanded(false);
    setSession((value) => value + 1);
    onDismiss();
  }, [onDismiss]);
  const renderBackdrop = useCallback((props: BottomSheetBackdropProps) => (
    <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.07} pressBehavior="close">
      <Pressable style={StyleSheet.absoluteFill} onPress={dismiss} accessibilityRole="button" accessibilityLabel="Dismiss new ride" />
    </BottomSheetBackdrop>
  ), [dismiss]);

  useEffect(() => {
    if (open) {
      sheet.current?.snapToIndex(expanded ? 1 : 0);
    } else {
      sheet.current?.close();
    }
  }, [open, expanded]);

  useFocusEffect(useCallback(() => {
    if (!open) return;
    const back = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => back.remove();
  }, [handleBack, open]));

  return (
    <View
      pointerEvents={open ? 'auto' : 'none'}
      style={styles.overlay}
      accessibilityViewIsModal={open}
      onAccessibilityEscape={handleBack}
    >
      <BottomSheet
        ref={sheet}
        index={open ? (expanded ? 1 : 0) : -1}
        snapPoints={snapPoints}
        animationConfigs={animationConfigs}
        enableDynamicSizing={false}
        enablePanDownToClose
        enableContentPanningGesture
        keyboardBehavior="extend"
        keyboardBlurBehavior="restore"
        backdropComponent={renderBackdrop}
        backgroundStyle={styles.background}
        onClose={handleClose}
      >
        <PlanningScreen key={session} inSheet nativeSheet onExpandedChange={setExpanded} onClose={dismiss} backActionRef={backAction} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 6 },
  background: { backgroundColor: '#f9f9f9', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
});
