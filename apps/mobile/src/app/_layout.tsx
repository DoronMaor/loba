import { Appearance, Platform, View } from 'react-native';
import { useLanguage } from '@/i18n/interface-locale';
import { memo, useCallback, useEffect, type ReactNode } from 'react';
import { FloatingNavigation } from '@/features/home/components/map-navigation';
import { routeAnimation } from '@/animations/navigation';
import { getThemedMapStyle } from '@/features/home/lib/open-free-map-config';
import { HomeLocationProvider } from '@/features/home/hooks/use-device-location';
import { useFonts } from 'expo-font';
import { fontSources } from '@/theme/typography';
import { FontAvailability } from '@/components/ui/app-text';
import { atlas, colors } from '@/theme';
import { LocaleProvider, Stack, usePathname } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/lib/query/query-provider';
import { MotionPreferences, useReducedMotion } from '@/animations/motion-preferences';
import { ActiveJourneyProvider } from '@/features/journey/hooks/active-journey-context';

if (Platform.OS === 'android') Appearance.setColorScheme('light');
void SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 0, fade: false });

const Navigation = memo(function Navigation() {
  const reduced = useReducedMotion();
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true, presentation: 'card', animation: routeAnimation(reduced) }}>
      {/* Home must clear the planning sheet and update its map before the return transition. */}
      <Stack.Screen name="index" options={{ freezeOnBlur: false }} />
      {/* Keep Android's previous native texture attached behind the opaque Results screen. */}
      <Stack.Screen name="plan/results" options={Platform.OS === 'android' ? {
        presentation: 'transparentModal', contentStyle: {backgroundColor: atlas.paper},
      } : {}} />
      {/* A line can open over Search while Home's native map is still attached. */}
      <Stack.Screen name="lines/[id]/index" options={Platform.OS === 'android' ? {
        presentation: 'transparentModal', animation: 'none', contentStyle: {backgroundColor: atlas.paper},
      } : {}} />
      {(['search', 'profile'] as const).map(name => (
        <Stack.Screen key={name} name={name} options={{
          presentation: 'transparentModal',
          animation: reduced !== false ? 'none' : name === 'profile'
            ? 'slide_from_left'
            : 'slide_from_right',
          animationTypeForReplace: 'push',
          contentStyle: { backgroundColor: 'transparent' },
        }} />
      ))}
    </Stack>
  );
});

function HomeRouteGate({ ready, loaded, children }: { ready: boolean; loaded: boolean; children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  // Load only the coordinate-free style while GPS and the original intro run.
  // First geographic tiles are still requested only after selecting the initial Home camera.
  useEffect(() => { if (isHome) void getThemedMapStyle().catch(() => { /* The map reports style failures when it mounts. */ }); }, [isHome]);
  const handleLayout = useCallback(() => {
    if (!isHome) SplashScreen.hide();
  }, [isHome]);
  return (
    <HomeLocationProvider enabled={isHome} canPrompt={ready}>
      {ready ? (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.ink }} onLayout={handleLayout}>
          <FontAvailability.Provider value={loaded}>{children}</FontAvailability.Provider>
        </GestureHandlerRootView>
      ) : null}
    </HomeLocationProvider>
  );
}

const AppShell = memo(function AppShell() {
  const language = useLanguage();
  const direction = language === 'he' ? 'rtl' : 'ltr';
  return (
    <ApiQueryProvider>
      <ActiveJourneyProvider>
        <LocaleProvider direction={direction}>
          <View style={{ flex: 1, direction }}>
            <FloatingNavigation><Navigation /></FloatingNavigation>
          </View>
        </LocaleProvider>
      </ActiveJourneyProvider>
    </ApiQueryProvider>
  );
});

export default function RootLayout() {
  const [loaded, error] = useFonts(fontSources);
  const ready = loaded || !!error;
  return (
    <MotionPreferences>
      <HomeRouteGate ready={ready} loaded={loaded}>
        <AppShell />
      </HomeRouteGate>
    </MotionPreferences>
  );
}
