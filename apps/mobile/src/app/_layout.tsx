import { Stack, usePathname } from 'expo-router';
import { isRunningInExpoGo } from 'expo';
import * as SplashScreen from 'expo-splash-screen';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/api/query-provider';
import { MotionPreferences } from '@/animations/motion-preferences';
import { ActiveJourneyProvider } from '@/features/journey/active-journey-context';

void SplashScreen.preventAutoHideAsync().catch(() => {});
if (!isRunningInExpoGo()) SplashScreen.setOptions({ duration: 0, fade: false });

export default function RootLayout() {
  const pathname = usePathname();
  return (
    <GestureHandlerRootView style={{ flex: 1, backgroundColor: '#202020' }} onLayout={() => {
      if (pathname !== '/') SplashScreen.hide();
    }}>
      <ApiQueryProvider>
        <ActiveJourneyProvider>
          <MotionPreferences><Stack screenOptions={{ headerShown: false, freezeOnBlur: true }} /></MotionPreferences>
        </ActiveJourneyProvider>
      </ApiQueryProvider>
    </GestureHandlerRootView>
  );
}
