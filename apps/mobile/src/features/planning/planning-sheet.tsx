import { colors } from '@/theme';
import { useCallback, useEffect, useLayoutEffect, useRef, useState, type ComponentRef } from 'react';
import { useFocusEffect } from 'expo-router';
import { Animated, BackHandler, Easing, Platform, StyleSheet, View } from 'react-native';
import { useReducedMotion } from '@/animations/motion-preferences';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { restingSheetHeight, type PlanningSheetProps } from './planning-sheet-props';
import { useSheetKeyboard } from './use-sheet-keyboard';

const useNativeDriver = Platform.OS !== 'web';
const settle = Easing.bezier(0.22, 0.75, 0.24, 1);

export function PlanningSheet(props: PlanningSheetProps) {
  return props.open === false ? null : <SheetContent {...props} />;
}

function SheetContent({ height, dismissLabel, onDismiss, children }: PlanningSheetProps) {
  const progress = useRef(new Animated.Value(0)).current;
  const shift = useRef(new Animated.Value(0)).current;
  const [closing, setClosing] = useState(false);
  const keyboardScope = useRef<ComponentRef<typeof View>>(null);
  const backAction = useRef<(() => boolean) | null>(null);
  const dismiss = useCallback(() => setClosing(true), []);
  const handleBack = useCallback(() => {
    if (!backAction.current?.()) dismiss();
    return true;
  }, [dismiss]);
  useSheetKeyboard(keyboardScope, handleBack);
  const [expanded, setExpanded] = useState(false);
  const reducedMotion = useReducedMotion();
  const restingHeight = restingSheetHeight(height);
  const panelHeight = expanded ? height : restingHeight;
  const previousLayout = useRef({ height, panelHeight });
  const slideDistance = closing && expanded ? height : restingHeight;

  useLayoutEffect(() => {
    const previous = previousLayout.current;
    previousLayout.current = { height, panelHeight };
    if (reducedMotion !== false || previous.height !== height) {
      shift.stopAnimation();
      shift.setValue(0);
      return;
    }

    const delta = panelHeight - previous.panelHeight;
    if (delta === 0) return;

    // Commit the new layout once, then move its top from the prior position.
    let active = true;
    let animation: Animated.CompositeAnimation | undefined;
    shift.stopAnimation((current) => {
      if (!active) return;
      shift.setValue(current + delta);
      animation = Animated.timing(shift, {
        toValue: 0,
        duration: expanded ? 240 : 200,
        easing: settle,
        useNativeDriver,
        isInteraction: false,
      });
      animation.start();
    });
    return () => { active = false; animation?.stop(); };
  }, [expanded, height, panelHeight, reducedMotion, shift]);

  useEffect(() => {
    if (reducedMotion === null) return;
    const end = closing ? 0 : 1;
    if (reducedMotion) {
      progress.setValue(end);
      if (closing) onDismiss();
      return;
    }
    const animation = Animated.timing(progress, {
      toValue: end,
      duration: closing ? 180 : 240,
      easing: closing ? Easing.in(Easing.quad) : settle,
      useNativeDriver,
      isInteraction: false,
    });
    animation.start(({ finished }) => { if (finished && closing) onDismiss(); });
    return () => animation.stop();
  }, [closing, onDismiss, progress, reducedMotion]);

  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', handleBack);
    return () => back.remove();
  }, [handleBack]));

  return (
    <View testID="planning-sheet" pointerEvents="box-none" style={styles.overlay} accessibilityViewIsModal onAccessibilityEscape={handleBack}>
      <Animated.View style={[styles.scrim, { opacity: progress }]} pointerEvents={closing ? 'none' : 'auto'}>
        <FeedbackPressable accessibilityRole="button" accessibilityLabel={dismissLabel} style={StyleSheet.absoluteFill} onPress={dismiss} tabIndex={-1} />
      </Animated.View>
      <Animated.View
        pointerEvents={closing ? 'none' : 'auto'}
        style={[styles.layer, { transform: [{ translateY: progress.interpolate({ inputRange: [0, 1], outputRange: [slideDistance, 0] }) }] }]}
      >
        <Animated.View style={{ transform: [{ translateY: shift }] }}>
          <View ref={keyboardScope} style={[styles.panel, { height: panelHeight }]}>
            {!expanded && <View style={styles.handle} />}
            {children({ dismiss, setExpanded, backAction, nativeSheet: false })}
          </View>
          <View pointerEvents="none" style={[styles.extension, { height }]} />
        </Animated.View>
      </Animated.View>
    </View>
  );
}

const styles = StyleSheet.create({
  overlay: { ...StyleSheet.absoluteFill, zIndex: 6, overflow: 'hidden' },
  scrim: { ...StyleSheet.absoluteFill, backgroundColor: colors.scrim },
  layer: { position: 'absolute', bottom: 0, left: 0, right: 0 },
  panel: { backgroundColor: colors.bgNeutral, borderTopLeftRadius: 28, borderTopRightRadius: 28, overflow: 'hidden' },
  handle: { marginTop: 10, width: 38, height: 4, borderRadius: 3, alignSelf: 'center', backgroundColor: colors.controlBorder },
  extension: { position: 'absolute', top: '100%', left: 0, right: 0, backgroundColor: colors.bgNeutral },
});
