import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/api/query-provider';
import { MotionPreferences } from '@/animations/motion-preferences';
import { ActiveJourneyProvider } from '@/features/journey/active-journey-context';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ApiQueryProvider>
        <ActiveJourneyProvider>
          <MotionPreferences><Stack screenOptions={{ headerShown: false, freezeOnBlur: true }} /></MotionPreferences>
        </ActiveJourneyProvider>
      </ApiQueryProvider>
    </GestureHandlerRootView>
  );
}
