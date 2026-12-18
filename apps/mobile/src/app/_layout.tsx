import { Stack } from 'expo-router';
import { GestureHandlerRootView } from 'react-native-gesture-handler';
import { ApiQueryProvider } from '@/api/query-provider';
import { MotionPreferences } from '@/animations/motion-preferences';

export default function RootLayout() {
  return (
    <GestureHandlerRootView style={{ flex: 1 }}>
      <ApiQueryProvider>
        <MotionPreferences><Stack screenOptions={{ headerShown: false, freezeOnBlur: true }} /></MotionPreferences>
      </ApiQueryProvider>
    </GestureHandlerRootView>
  );
}
