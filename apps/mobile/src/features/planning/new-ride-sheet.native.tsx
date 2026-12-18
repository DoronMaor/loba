import { useCallback, useMemo, useRef, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { BackHandler, StyleSheet, View } from 'react-native';
import BottomSheet, { BottomSheetBackdrop, type BottomSheetBackdropProps } from '@gorhom/bottom-sheet';
import { PlanningScreen } from './planning-screen';

function Backdrop(props: BottomSheetBackdropProps) {
  return <BottomSheetBackdrop {...props} appearsOnIndex={0} disappearsOnIndex={-1} opacity={0.07} />;
}

export function NewRideSheet({ height, onDismiss }: { height: number; onDismiss: () => void }) {
  const sheet = useRef<BottomSheet>(null);
  const [expanded, setExpanded] = useState(false);
  const snapPoints = useMemo(() => [Math.min(height * 0.8, Math.max(440, height * 0.68)), '100%'], [height]);
  const dismiss = useCallback(() => sheet.current?.close(), []);
  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', () => {
      dismiss();
      return true;
    });
    return () => back.remove();
  }, [dismiss]));

  return (
    <View style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={dismiss}>
      <BottomSheet
        ref={sheet}
        index={expanded ? 1 : 0}
        snapPoints={snapPoints}
        enableDynamicSizing={false}
        enablePanDownToClose
        enableContentPanningGesture
        keyboardBehavior="extend"
        keyboardBlurBehavior="restore"
        backdropComponent={Backdrop}
        backgroundStyle={styles.background}
        onClose={onDismiss}
      >
        <PlanningScreen inSheet nativeSheet onExpandedChange={setExpanded} onClose={dismiss} />
      </BottomSheet>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 6 },
  background: { backgroundColor: '#f9f9f9', borderTopLeftRadius: 28, borderTopRightRadius: 28 },
});
