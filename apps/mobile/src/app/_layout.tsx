import { Platform, StatusBar, View } from 'react-native';
import { useLanguage } from '@/i18n/interface-locale';
import { memo, useCallback, useEffect, type ReactNode } from 'react';
import { FloatingNavigation } from '@/features/home/components/map-navigation';
import { routeAnimation } from '@/animations/navigation';
import { getThemedMapStyle } from '@/features/home/lib/open-free-map-config';
import { HomeLocationProvider } from '@/features/home/hooks/use-device-location';
import { useFonts } from 'expo-font';
import { fontSources } from '@/theme/typography';
import { FontAvailability } from '@/components/ui/app-text';
import { AppColorSchemeContext, themes, useTheme, type AppColorScheme } from '@/theme';
import { applyColorSchemePreference, useResolvedColorScheme } from '@/theme/color-scheme';
import { DarkTheme, DefaultTheme, LocaleProvider, Stack, ThemeProvider, usePathname } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/lib/query/query-provider';
import { MotionPreferences, useReducedMotion } from '@/animations/motion-preferences';
import { ActiveJourneyProvider } from '@/features/journey/hooks/active-journey-context';

applyColorSchemePreference();
void SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 0, fade: false });

const navigationThemes = {
  light: navigationTheme(DefaultTheme, 'light'),
  dark: navigationTheme(DarkTheme, 'dark'),
};

function navigationTheme(base: typeof DefaultTheme, scheme: AppColorScheme) {
  const { colors } = themes[scheme];
  return { ...base, colors: { ...base.colors, primary: colors.accent, background: colors.bg,
    card: colors.surface, text: colors.ink, border: colors.border, notification: colors.danger } };
}

const Navigation = memo(function Navigation() {
  const { atlas } = useTheme();
  const reduced = useReducedMotion();
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true, presentation: 'card', animation: routeAnimation(reduced) }}>
      {/* Home must clear the planning sheet and update its map before the return transition. */}
      <Stack.Screen name="index" options={{ freezeOnBlur: false }} />
      {/* Keep Android's previous native texture attached behind the opaque Results screen. */}
      <Stack.Screen name="plan/results" options={Platform.OS === 'android' ? {
        presentation: 'transparentModal', contentStyle: {backgroundColor: atlas.paper},
      } : {}} />
      {/* Keep the previous screen mounted for Back while the detail sheet owns its transitions. */}
      {(['lines/[id]/index', 'station/[id]'] as const).map(name => (
        <Stack.Screen key={name} name={name} options={{
          presentation: 'transparentModal', animation: 'none', gestureEnabled: false,
          contentStyle: {backgroundColor: atlas.paper},
        }} />
      ))}
      {(['search', 'profile'] as const).map(name => (
        <Stack.Screen key={name} name={name} options={{
          presentation: 'transparentModal',
          animation: name === 'profile' && reduced === false ? 'slide_from_left' : 'none',
          animationTypeForReplace: 'push',
          contentStyle: { backgroundColor: 'transparent' },
        }} />
      ))}
    </Stack>
  );
});

function HomeRouteGate({ ready, loaded, scheme, children }: { ready: boolean; loaded: boolean; scheme: AppColorScheme; children: ReactNode }) {
  const pathname = usePathname();
  const isHome = pathname === '/';
  // Load only the coordinate-free style while GPS and the original intro run.
  // First geographic tiles are still requested only after selecting the initial Home camera.
  useEffect(() => { if (isHome) void getThemedMapStyle(scheme).catch(() => { /* The map reports style failures when it mounts. */ }); }, [isHome, scheme]);
  const handleLayout = useCallback(() => {
    if (!isHome) SplashScreen.hide();
  }, [isHome]);
  return (
    <HomeLocationProvider enabled={isHome || pathname === '/search' || pathname === '/plan' || pathname === '/plan/results'} canPrompt={isHome && ready}>
      {ready ? (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: isHome ? themes.light.colors.ink : themes[scheme].colors.bg }} onLayout={handleLayout}>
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
  const scheme = useResolvedColorScheme();
  useEffect(() => {
    if (Platform.OS !== 'android') return;
    let active = true;
    void import('expo-system-ui').then(ui => {
      if (active) return ui.setBackgroundColorAsync(themes[scheme].colors.bg);
    }).catch(() => { /* Older development builds may lack ExpoSystemUI. */ });
    return () => { active = false; };
  }, [scheme]);
  const [loaded, error] = useFonts(fontSources);
  const ready = loaded || !!error;
  return (
    <AppColorSchemeContext.Provider value={scheme}>
      <ThemeProvider value={navigationThemes[scheme]}>
        <StatusBar barStyle={scheme === 'dark' ? 'light-content' : 'dark-content'} />
        <MotionPreferences>
          <HomeRouteGate ready={ready} loaded={loaded} scheme={scheme}>
            <AppShell />
          </HomeRouteGate>
        </MotionPreferences>
      </ThemeProvider>
    </AppColorSchemeContext.Provider>
  );
}
