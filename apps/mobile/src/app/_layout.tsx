import { Appearance, I18nManager, Platform } from 'react-native';
import { useEffect } from 'react';
import { FloatingNavigation } from '@/features/home/components/map-navigation';
import { routeAnimation } from '@/animations/navigation';
import { getThemedMapStyle } from '@/features/home/lib/open-free-map-config';
import { HomeLocationProvider } from '@/features/home/hooks/use-device-location';
import { useFonts } from 'expo-font';
import { fontSources } from '@/theme/typography';
import { FontAvailability } from '@/components/ui/app-text';
import { atlas, colors } from '@/theme';
import { Stack, usePathname } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/lib/query/query-provider';
import { MotionPreferences, useReducedMotion } from '@/animations/motion-preferences';
import { ActiveJourneyProvider } from '@/features/journey/hooks/active-journey-context';

if (Platform.OS === 'android') Appearance.setColorScheme('light');
void SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 0, fade: false });

function Navigation() {
  const reduced = useReducedMotion();
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true, presentation: 'card', animation: routeAnimation(reduced) }}>
      {/* Home must clear the planning sheet and update its map before the return transition. */}
      <Stack.Screen name="index" options={{ freezeOnBlur: false }} />
      {/* Keep Android's previous native texture attached behind the opaque Results screen. */}
      <Stack.Screen name="plan/results" options={Platform.OS === 'android' ? {
        presentation: 'transparentModal', contentStyle: {backgroundColor: atlas.paper},
      } : {}} />
      {(['search', 'profile'] as const).map(name => (
        <Stack.Screen key={name} name={name} options={{
          presentation: 'transparentModal',
          animation: reduced !== false ? 'none' : name === 'profile'
            ? I18nManager.isRTL ? 'slide_from_right' : 'slide_from_left'
            : I18nManager.isRTL ? 'slide_from_left' : 'slide_from_right',
          animationTypeForReplace: 'push',
          contentStyle: { backgroundColor: 'transparent' },
        }} />
      ))}
      <Stack.Screen name="journey" options={{
        contentStyle: { backgroundColor: atlas.paper },
      }} />
    </Stack>
  );
}

export default function RootLayout() {
  const pathname = usePathname();
  const [loaded, error] = useFonts(fontSources);
  // Load only the coordinate-free style while GPS and the original intro run.
  // First geographic tiles are still requested only after selecting the initial Home camera.
  useEffect(() => { if (pathname === '/') void getThemedMapStyle(); }, [pathname]);
  const ready = loaded || !!error;
  return (
    <MotionPreferences>
      <HomeLocationProvider enabled={pathname === '/'} canPrompt={ready}>
        {ready ? (
          <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.ink }} onLayout={() => {
            if (pathname !== '/') SplashScreen.hide();
          }}>
            <FontAvailability.Provider value={loaded}>
              <ApiQueryProvider>
                <ActiveJourneyProvider>
                  <FloatingNavigation><Navigation /></FloatingNavigation>
                </ActiveJourneyProvider>
              </ApiQueryProvider>
            </FontAvailability.Provider>
          </GestureHandlerRootView>
        ) : null}
      </HomeLocationProvider>
    </MotionPreferences>
  );
}
