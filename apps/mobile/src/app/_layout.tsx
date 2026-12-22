import { Platform } from 'react-native';
import { useEffect } from 'react';
import { getThemedMapStyle } from '@/features/home/open-free-map-config';
import { HomeLocationProvider } from '@/features/home/use-device-location';
import { useFonts } from 'expo-font';
import { fontSources } from '@/theme/typography';
import { FontAvailability } from '@/components/app-text';
import { colors } from '@/theme';
import { Stack, usePathname } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/api/query-provider';
import { MotionPreferences, useReducedMotion } from '@/animations/motion-preferences';
import { ActiveJourneyProvider } from '@/features/journey/active-journey-context';

void SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 0, fade: false });

function Navigation() {
  const reduced = useReducedMotion();
  return (
    <Stack screenOptions={{ headerShown: false, freezeOnBlur: true }}>
      {/* Home must clear the planning sheet and update its map before Zen fades out. */}
      <Stack.Screen name="index" options={{ freezeOnBlur: false }} />
      {/* Keep Android's previous native texture attached behind the opaque Results screen. */}
      <Stack.Screen name="plan/results" options={Platform.OS === 'android' ? {
        presentation: 'transparentModal', contentStyle: {backgroundColor: colors.surface},
        animation: reduced === true ? 'none' : 'slide_from_right',
      } : {}} />
      <Stack.Screen name="journey" options={{
        animation: reduced === false ? 'fade' : 'none',
        animationDuration: 240,
        contentStyle: { backgroundColor: colors.dark },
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
    <HomeLocationProvider enabled={pathname === '/'} canPrompt={ready}>
      {ready ? (
        <GestureHandlerRootView style={{ flex: 1, backgroundColor: colors.ink }} onLayout={() => {
          if (pathname !== '/') SplashScreen.hide();
        }}>
          <FontAvailability.Provider value={loaded}>
            <ApiQueryProvider>
              <ActiveJourneyProvider>
                <MotionPreferences><Navigation /></MotionPreferences>
              </ActiveJourneyProvider>
            </ApiQueryProvider>
          </FontAvailability.Provider>
        </GestureHandlerRootView>
      ) : null}
    </HomeLocationProvider>
  );
}
