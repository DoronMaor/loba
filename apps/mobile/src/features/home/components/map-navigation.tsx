import { message, useLanguage } from '@/i18n/interface-locale';
import { router, usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Animated, { Easing, FadeInUp, useAnimatedStyle, useSharedValue, withSpring, withTiming } from 'react-native-reanimated';
import { useReducedMotion } from '@/animations/motion-preferences';
import { springConfig } from '@/animations/use-morph';
import type { ReactNode } from 'react';
import { StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { Icon } from '@/components/icons/icon';
import { playHaptic } from '@/components/ui/selection-feedback';
import { useTheme, themedStyles } from '@/theme/index';

type Destination = 'profile' | 'search';

type NavigationProps = {
  active?: Destination;
  onDestination: (destination: Destination) => void;
  onNewRide: React.ComponentProps<typeof FeedbackPressable>['onPress'];
  onHeight?: (height: number) => void;
};

type HomeRegistry = {
  get: () => NavigationProps | undefined;
  getRideBar: () => ((destination?: Destination) => ReactNode) | undefined;
  setRideBar: (render: ((destination?: Destination) => ReactNode) | undefined) => void;
  set: (value: NavigationProps | undefined) => void;
  subscribe: (listener: () => void) => () => void;
};

const RegisterHomeNavigation = createContext<HomeRegistry | null>(null);
const barBorder = 1;
const barPadding = 5;
const buttonGap = 4;
const minimumButtonWidth = 44;
const barEntrance = FadeInUp.duration(240).easing(Easing.out(Easing.cubic))
  .withInitialValues({ transform: [{translateY: 10}] });

function FloatingBarOverlay({ registry }: { registry: HomeRegistry }) {
  const path = usePathname();
  const [, refresh] = useState(0);
  useLayoutEffect(() => {
    const update = () => refresh(version => version + 1);
    const unsubscribe = registry.subscribe(update);
    update();
    return unsubscribe;
  }, [registry]);
  const home = registry.get();
  const rideBar = registry.getRideBar();
  const active = path === '/profile' ? 'profile' : path === '/search' ? 'search' : undefined;
  if (rideBar && (path === '/' || active)) return rideBar(active);
  const visible = active !== undefined || (path === '/' && home !== undefined);
  if (!visible) return null;
  return (
    <MapNavigation
      active={active}
      onHeight={path === '/' ? home?.onHeight : undefined}
      onDestination={destination => {
        if (!active) {
          home?.onDestination(destination);
        } else {
          router.replace(destination === 'profile' ? '/profile' : '/search');
        }
      }}
      onNewRide={event => {
        if (!active) {
          home?.onNewRide?.(event);
        } else {
          playHaptic('light');
          router.dismissTo({pathname: '/', params: {newRide: '1'}});
        }
      }}
    />
  );
}

export function FloatingNavigation({ children }: {children: ReactNode}) {
  const [registry] = useState<HomeRegistry>(() => {
    let current: NavigationProps | undefined;
    let rideBar: ReturnType<HomeRegistry['getRideBar']>;
    const listeners = new Set<() => void>();
    return {
      get: () => current,
      getRideBar: () => rideBar,
      setRideBar: render => { rideBar = render; listeners.forEach(listener => listener()); },
      set: value => { current = value; listeners.forEach(listener => listener()); },
      subscribe: listener => { listeners.add(listener); return () => { listeners.delete(listener); }; },
    };
  });
  return (
    <RegisterHomeNavigation.Provider value={registry}>
      {children}
      <FloatingBarOverlay registry={registry} />
    </RegisterHomeNavigation.Provider>
  );
}

export function HomeNavigation({visible, ...props}: NavigationProps & {visible: boolean}) {
  const registry = useContext(RegisterHomeNavigation);
  const latest = useRef(props);
  latest.current = props;
  useLayoutEffect(() => {
    if (!registry || !visible) return;
    registry.set({
      onDestination: destination => latest.current.onDestination(destination),
      onNewRide: event => latest.current.onNewRide?.(event),
      onHeight: height => latest.current.onHeight?.(height),
    });
    return () => registry.set(undefined);
  }, [registry, visible]);
  return !registry && visible ? <MapNavigation {...props} /> : null;
}

export function RideNavigation({ render }: { render: NonNullable<ReturnType<HomeRegistry['getRideBar']>> }) {
  const registry = useContext(RegisterHomeNavigation);
  useLayoutEffect(() => {
    if (!registry) return;
    registry.setRideBar(render);
    return () => registry.setRideBar(undefined);
  }, [registry, render]);
  return registry ? null : render();
}

export function useNavigationWidths() {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const barWidth = Math.min(420, width - insets.left - insets.right - 32);
  const buttonsWidth = barWidth - 2 * (barBorder + barPadding + buttonGap);
  const sideWidth = Math.max(minimumButtonWidth, buttonsWidth / 3.5);
  const primaryWidth = Math.max(minimumButtonWidth, buttonsWidth - 2 * sideWidth);
  return {barWidth, sideWidth, primaryWidth};
}

export function NavigationHighlight({active, sideWidth, primaryWidth}: {
  active?: Destination; sideWidth: number; primaryWidth: number;
}) {
  const styles = useStyles();
  const reduced = useReducedMotion();
  const target = active === 'search' ? 1 : active === 'profile' ? 0 : 0.5;
  const position = useSharedValue(target);
  const centerDistance = sideWidth / 2 + buttonGap + primaryWidth / 2;
  useEffect(() => {
    position.value = reduced === false ? withSpring(target, springConfig) : target;
  }, [target, position, reduced]);
  const highlight = useAnimatedStyle(() => {
    const progress = position.value;
    const centerWeight = 1 - Math.abs(progress - 0.5) * 2;
    const width = sideWidth + (primaryWidth - sideWidth) * centerWeight;
    const offset = (progress - 0.5) * 2 * centerDistance;
    return { width, transform: [{translateX: offset}] };
  });
  return <View pointerEvents="none" style={styles.highlightTrack}>
    <Animated.View style={[styles.highlight, highlight]} />
  </View>;
}

export function RideDetailsChevron({ visible, expanded }: { visible: boolean; expanded: boolean }) {
  const { colors } = useTheme();
  const styles = useStyles();
  const reduced = useReducedMotion();
  const opacity = useSharedValue(visible ? 1 : 0);
  useEffect(() => {
    const target = visible ? 1 : 0;
    opacity.value = reduced === false ? withTiming(target, { duration: 220 }) : target;
  }, [opacity, reduced, visible]);
  const fade = useAnimatedStyle(() => ({ opacity: opacity.value }));

  return <Animated.View pointerEvents="none" style={fade}>
    <View style={expanded && styles.openChevron}>
      <Icon name="chevronDown" size={14} color={colors.ink} />
    </View>
  </Animated.View>;
}

function MapNavigation({active, onDestination, onNewRide, onHeight}: NavigationProps) {
  const { colors } = useTheme();
  const styles = useStyles();
  useLanguage();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const {barWidth, sideWidth, primaryWidth} = useNavigationWidths();
  function destinationButton(destination: Destination, label: string) {
    return <FeedbackPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: active === destination}}
      style={[styles.action, {width: sideWidth}]}
      onPress={() => { if (active !== destination) { playHaptic('selection'); onDestination(destination); } }}>
      <Icon name={destination} size={22} color={active === destination ? colors.darkElevated : colors.ink} />
    </FeedbackPressable>;
  }
  return (
    <Animated.View entering={reduced === false ? barEntrance : undefined}
      onLayout={({nativeEvent}) => onHeight?.(nativeEvent.layout.height)}
      style={[styles.bar, styles.light, {bottom: Math.max(insets.bottom + 8, 16),
        width: barWidth}]}>
      <NavigationHighlight active={active} sideWidth={sideWidth} primaryWidth={primaryWidth} />
      {destinationButton('profile', message('profile'))}
      <FeedbackPressable testID="home-new-ride" accessibilityRole="button" accessibilityLabel={message('newRide')} onPress={onNewRide} style={[styles.primary, {width: primaryWidth}]}>
        <Icon name="plus" size={21} strokeWidth={2.1} color={!active ? colors.darkElevated : colors.ink} />
        <Text maxFontSizeMultiplier={1.25} style={[styles.primaryLabel, !active && styles.onHighlight]}>{message('newRide')}</Text>
      </FeedbackPressable>
      {destinationButton('search', message('search'))}
    </Animated.View>
  );
}

export function MapDestination({ children }: {children: (bottomPadding: number) => ReactNode}) {
  const styles = useStyles();
  const insets = useSafeAreaInsets();
  return <View style={styles.destination}>{children(insets.bottom + 88)}</View>;
}

const useStyles = themedStyles(({ colors }) => StyleSheet.create({
  openChevron: { transform: [{ rotate: '180deg' }] },
  destination: {flex: 1, backgroundColor: colors.bg},
  bar: {direction: 'ltr', position: 'absolute', alignSelf: 'center', borderWidth: barBorder, borderRadius: 34,
    padding: barPadding, gap: buttonGap, flexDirection: 'row', alignItems: 'center', zIndex: 10, boxShadow: `0px 5px 18px ${colors.shadow}`},
  light: {backgroundColor: colors.glassSurface, borderColor: colors.glassBorder},
  highlightTrack: {...StyleSheet.absoluteFill, top: barPadding, bottom: barPadding, alignItems: 'center'},
  highlight: {flex: 1, borderRadius: 26, backgroundColor: colors.brandGreen},
  action: {minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25},
  primary: {minHeight: 54, paddingHorizontal: 8, borderRadius: 28,
    flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center'},
  primaryLabel: {flexShrink: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink},
  onHighlight: {color: colors.darkElevated},
}));
