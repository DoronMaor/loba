import { useReducedMotion } from '@/animations/motion-preferences';
import { springConfig, useMorph } from '@/animations/use-morph';
import { useTheme, themedStyles } from '@/theme';
import { createContext, useCallback, useContext, useLayoutEffect, useRef, useState, type ReactNode } from 'react';
import { StyleSheet, View, type LayoutRectangle, type PressableProps, type StyleProp, type ViewProps, type ViewStyle } from 'react-native';
import Animated, { useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { FeedbackPressable } from './feedback-pressable';

type OptionKey = string | number;
type Surface = LayoutRectangle & Pick<ViewStyle, 'backgroundColor' | 'borderRadius' | 'opacity'>;

const SelectionGroupContext = createContext<{
  hasHighlight: boolean;
  highlightStyle?: StyleProp<ViewStyle>;
  surfaces: ReadonlyMap<OptionKey, Surface>;
  report: (key: OptionKey, surface?: Surface) => void;
} | null>(null);

function surfacePosition({ x, y, width, height, borderRadius }: Surface): ViewStyle {
  return { position: 'absolute', start: x, top: y, width, height, borderRadius };
}

export function SelectionGroup({ value, highlightStyle, children, ...props }: ViewProps & {
  value: OptionKey | undefined;
  highlightStyle?: StyleProp<ViewStyle>;
}) {
  const styles = useStyles();
  const [surfaces, setSurfaces] = useState(() => new Map<OptionKey, Surface>());
  const { layout } = useMorph();
  const report = useCallback((key: OptionKey, surface?: Surface) => {
    setSurfaces(previous => {
      const existing = previous.get(key);
      if (!surface && !existing) return previous;
      if (surface && existing && surface.x === existing.x && surface.y === existing.y &&
        surface.width === existing.width && surface.height === existing.height &&
        surface.borderRadius === existing.borderRadius && surface.backgroundColor === existing.backgroundColor &&
        surface.opacity === existing.opacity) return previous;
      const next = new Map(previous);
      if (surface) next.set(key, surface);
      else next.delete(key);
      return next;
    });
  }, []);
  const selected = value === undefined ? undefined : surfaces.get(value);

  return (
    <View {...props}>
      <View pointerEvents="none" style={styles.track} importantForAccessibility="no-hide-descendants">
        {Array.from(surfaces, ([key, surface]) => (
          <View key={key} style={[surfacePosition(surface), { backgroundColor: surface.backgroundColor, opacity: surface.opacity }]} />
        ))}
        {selected && (
          <Animated.View testID="selection-fill" layout={layout}
            style={[surfacePosition(selected), styles.ink, highlightStyle, { opacity: selected.opacity }]} />
        )}
      </View>
      <SelectionGroupContext.Provider value={{ hasHighlight: !!selected, highlightStyle, surfaces, report }}>
        {children}
      </SelectionGroupContext.Provider>
    </View>
  );
}

type Props = Omit<PressableProps, 'children' | 'style' | 'accessibilityState'> & {
  selected: boolean;
  optionKey?: OptionKey;
  style?: StyleProp<ViewStyle>;
  surfaceStyle?: StyleProp<ViewStyle>;
  surfaceTestID?: string;
  children: (foreground: string) => ReactNode;
};

export function SelectionOption({ selected, optionKey, disabled, style, surfaceStyle, surfaceTestID, children, accessibilityRole = 'button', onLayout, ...props }: Props) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reducedMotion = useReducedMotion();
  const previous = useRef(selected);
  const scale = useSharedValue(1);
  const group = useContext(SelectionGroupContext);
  const report = !surfaceStyle && optionKey !== undefined ? group?.report : undefined;
  const shape = StyleSheet.flatten(surfaceStyle ?? style);
  const measured = optionKey !== undefined && group?.surfaces.has(optionKey);
  const sharedHighlight = !!report && !!group?.hasHighlight;

  useLayoutEffect(() => {
    if (optionKey === undefined || !report) return;
    return () => report(optionKey);
  }, [optionKey, report]);

  useLayoutEffect(() => {
    const newlySelected = selected && !previous.current;
    previous.current = selected;
    if (newlySelected && !report && !disabled && reducedMotion === false) {
      scale.value = 0.94;
      scale.value = withSpring(1, springConfig);
    } else {
      scale.value = 1;
    }
  }, [disabled, reducedMotion, report, scale, selected]);

  const motion = useAnimatedStyle(() => ({ transform: [{ scale: scale.value }] }));
  const foreground = selected ? colors.selectionInk : colors.ink;
  const target = [styles.target, !surfaceStyle && styles.option, style, report && measured && styles.clearSurface];
  const content = <>
    {selected && !sharedHighlight && <Animated.View testID="selection-fill" pointerEvents="none" accessible={false}
      style={[styles.selection, { borderRadius: shape?.borderRadius }, group?.highlightStyle, motion]} />}
    {children(foreground)}
  </>;
  return (
    <FeedbackPressable {...props} disabled={disabled} accessibilityRole={accessibilityRole}
      onLayout={report && optionKey !== undefined ? event => {
        report(optionKey, {
          ...event.nativeEvent.layout,
          borderRadius: shape?.borderRadius,
          backgroundColor: shape?.backgroundColor ?? colors.surfaceMuted,
          opacity: disabled ? 0.5 : undefined,
        });
        onLayout?.(event);
      } : onLayout}
      accessibilityState={accessibilityRole === 'radio'
        ? { checked: selected, disabled: !!disabled }
        : { selected, disabled: !!disabled }}
       style={disabled ? () => [...target, styles.disabled] : target}>
      {surfaceStyle ? <View testID={surfaceTestID} pointerEvents="none" style={surfaceStyle}>{content}</View> : content}
    </FeedbackPressable>
  );
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  target: { justifyContent: 'center', alignItems: 'center', minHeight: 44 },
  option: { backgroundColor: colors.surfaceMuted },
  clearSurface: { backgroundColor: 'transparent' },
  track: { ...StyleSheet.absoluteFill, direction: 'ltr' },
  ink: { backgroundColor: colors.selectionSurface },
  selection: { ...StyleSheet.absoluteFill, backgroundColor: colors.selectionSurface },
  disabled: { opacity: 0.5 },
}));
