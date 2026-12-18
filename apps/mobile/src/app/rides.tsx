import { FeedbackPressable } from '@/components/feedback-pressable';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, Text } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { mockApi, type Trip } from '@/api';
import { Back } from '@/features/profile/profile-screen';

export default function RideHistory() {
  const [rides, setRides] = useState<Trip[]>();
  useFocusEffect(useCallback(() => {
    let active = true;
    void mockApi.getRideHistory().then((items) => { if (active) setRides(items); });
    return () => { active = false; };
  }, []));
  return (
    <SafeAreaView style={styles.page}>
      <ScrollView contentContainerStyle={styles.content}>
        <Back />
        <Text accessibilityRole="header" style={styles.title}>My rides</Text>
        {rides?.map((ride) => <Text key={ride.id} style={styles.card}>{ride.destination.name} · Line {ride.line} · {ride.minutes} min</Text>)}
        {rides?.length === 0 && <>
          <Image source={require('../../assets/images/rides/empty-route.png')} contentFit="cover" accessible={false} style={styles.illustration} />
          <Text>No completed rides yet.</Text>
        </>}
        <FeedbackPressable accessibilityRole="button" style={styles.button} onPress={() => router.push('/plan')}><Text style={styles.buttonLabel}>New ride</Text></FeedbackPressable>
      </ScrollView>
    </SafeAreaView>
  );
}
const styles = StyleSheet.create({
  page: { flex: 1, backgroundColor: '#f7f6f5' },
  content: { width: '100%', maxWidth: 490, alignSelf: 'center', padding: 18, gap: 16, alignItems: 'flex-start' },
  illustration: { width: '100%', height: 124, borderRadius: 18 },
  title: { fontSize: 35, fontWeight: '900' },
  card: { padding: 14, backgroundColor: 'white', borderRadius: 14, width: '100%', fontWeight: '600' },
  button: { backgroundColor: '#202020', borderRadius: 24, paddingHorizontal: 18, paddingVertical: 13 },
  buttonLabel: { color: 'white', fontWeight: '800' },
});
