import { router } from 'expo-router';
import { StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { OpenFreeMap } from './open-free-map';

export function ExploreMapScreen() {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={{ flex: 1, backgroundColor: '#eef1eb', paddingTop: top, paddingBottom: bottom }}>
      <View style={styles.header}>
        <FeedbackPressable accessibilityRole="button" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}>
          <Text style={styles.title}>Back</Text>
        </FeedbackPressable>
        <Text accessibilityRole="header" style={styles.title}>Explore map</Text>
      </View>
      <View style={styles.map}><OpenFreeMap /></View>
    </View>
  );
}

const styles = StyleSheet.create({
  header: { flexDirection: 'row', alignItems: 'center', gap: 12, paddingHorizontal: 16 },
  back: { minHeight: 48, justifyContent: 'center', paddingEnd: 8 },
  title: { color: '#213329', fontSize: 16, fontWeight: '700' },
  map: { flex: 1, justifyContent: 'center', alignItems: 'center' },
});
