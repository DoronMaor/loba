import { router, usePathname } from 'expo-router';
import { createContext, useContext, useEffect, useLayoutEffect, useRef, useState } from 'react';
import Animated, { Easing, FadeInUp, useAnimatedStyle, useSharedValue, withSpring } from 'react-native-reanimated';
import { useReducedMotion } from '@/animations/motion-preferences';
import { springConfig } from '@/animations/use-morph';
import { atlasCopy as t } from '@/components/ui/fold-atlas';
import type { ReactNode } from 'react';
import { I18nManager, StyleSheet, Text, useWindowDimensions, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { Icon } from '@/components/icons/icon';
import { playHaptic } from '@/components/ui/selection-feedback';
import { colors } from '@/theme/index';

type Destination = 'profile' | 'search';

type NavigationProps = {
  active?: Destination;
  onDestination: (destination: Destination) => void;
  onNewRide: React.ComponentProps<typeof FeedbackPressable>['onPress'];
  onHeight?: (height: number) => void;
};

type HomeRegistry = {
  get: () => NavigationProps | undefined;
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
  const [home, setHome] = useState<NavigationProps | undefined>(() => registry.get());
  useEffect(() => registry.subscribe(() => setHome(registry.get())), [registry]);
  const active = path === '/profile' ? 'profile' : path === '/search' ? 'search' : undefined;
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
    const listeners = new Set<() => void>();
    return {
      get: () => current,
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

function MapNavigation({active, onDestination, onNewRide, onHeight}: NavigationProps) {
  const { width } = useWindowDimensions();
  const insets = useSafeAreaInsets();
  const reduced = useReducedMotion();
  const position = useSharedValue(active === 'search' ? 1 : active === 'profile' ? 0 : 0.5);
  const barWidth = Math.min(420, width - insets.left - insets.right - 32);
  const buttonsWidth = barWidth - 2 * (barBorder + barPadding + buttonGap);
  const sideWidth = Math.max(minimumButtonWidth, buttonsWidth / 3.5);
  const primaryWidth = Math.max(minimumButtonWidth, buttonsWidth - 2 * sideWidth);
  const centerDistance = sideWidth / 2 + buttonGap + primaryWidth / 2;
  useEffect(() => {
    const target = active === 'search' ? 1 : active === 'profile' ? 0 : 0.5;
    position.value = reduced === false ? withSpring(target, springConfig) : target;
  }, [active, position, reduced]);
  const rtl = I18nManager.isRTL;
  const highlight = useAnimatedStyle(() => {
    const progress = position.value;
    const centerWeight = 1 - Math.abs(progress - 0.5) * 2;
    const width = sideWidth + (primaryWidth - sideWidth) * centerWeight;
    const offset = (progress - 0.5) * 2 * centerDistance;
    return { width, transform: [{translateX: rtl ? -offset : offset}] };
  });
  function destinationButton(destination: Destination, label: string) {
    return <FeedbackPressable accessibilityRole="button" accessibilityLabel={label} accessibilityState={{selected: active === destination}}
      style={[styles.action, {width: sideWidth}]}
      onPress={() => { if (active !== destination) { playHaptic('selection'); onDestination(destination); } }}>
      <Icon name={destination} size={22} color={colors.ink} />
    </FeedbackPressable>;
  }
  return (
    <Animated.View entering={reduced === false ? barEntrance : undefined}
      onLayout={({nativeEvent}) => onHeight?.(nativeEvent.layout.height)}
      style={[styles.bar, styles.light, {bottom: Math.max(insets.bottom + 8, 16),
        width: barWidth}]}>
      <View pointerEvents="none" style={styles.highlightTrack}>
        <Animated.View style={[styles.highlight, highlight]} />
      </View>
      {destinationButton('profile', t('Profile','פרופיל'))}
      <FeedbackPressable testID="home-new-ride" accessibilityRole="button" accessibilityLabel={t('New ride','נסיעה חדשה')} onPress={onNewRide} style={[styles.primary, {width: primaryWidth}]}>
        <Icon name="plus" size={21} strokeWidth={2.1} color={colors.ink} />
        <Text maxFontSizeMultiplier={1.25} style={styles.primaryLabel}>{t('New ride','נסיעה חדשה')}</Text>
      </FeedbackPressable>
      {destinationButton('search', t('Search','חיפוש'))}
    </Animated.View>
  );
}

export function MapDestination({ children }: {children: ReactNode}) {
  const insets = useSafeAreaInsets();
  return <View style={[styles.destination, {paddingBottom: insets.bottom + 88}]}>{children}</View>;
}

const styles = StyleSheet.create({
  destination: {flex: 1, backgroundColor: colors.bg},
  bar: {position: 'absolute', alignSelf: 'center', borderWidth: barBorder, borderRadius: 34,
    padding: barPadding, gap: buttonGap, flexDirection: 'row', alignItems: 'center', zIndex: 10, boxShadow: `0px 5px 18px ${colors.shadow}`},
  light: {backgroundColor: colors.glassSurface, borderColor: colors.glassBorder},
  highlightTrack: {...StyleSheet.absoluteFill, top: barPadding, bottom: barPadding, alignItems: 'center'},
  highlight: {flex: 1, borderRadius: 26, backgroundColor: colors.brandGreen},
  action: {minHeight: 50, alignItems: 'center', justifyContent: 'center', borderRadius: 25},
  primary: {minHeight: 54, paddingHorizontal: 8, borderRadius: 28,
    flexDirection: 'row', gap: 6, alignItems: 'center', justifyContent: 'center'},
  primaryLabel: {flexShrink: 1, textAlign: 'center', fontSize: 15, fontWeight: '700', color: colors.ink},
});
