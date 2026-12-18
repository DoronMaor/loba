import { FeedbackPressable } from '@/components/feedback-pressable';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Text } from 'react-native';
import { colors, typography } from '@/theme';
import { mockApi, type Trip } from '@/api';
import { Screen } from '@/components/screen';

export default function RideHistory() {
  const [rides, setRides] = useState<Trip[]>();
  useFocusEffect(useCallback(() => {
    let active = true;
    void mockApi.getRideHistory().then((items) => { if (active) setRides(items); });
    return () => { active = false; };
  }, []));
  return (
    <Screen contentStyle={styles.content}>
      <Text accessibilityRole="header" style={styles.title}>My rides</Text>
      {rides?.map((ride) => <Text key={ride.id} style={styles.card}>{ride.destination.name} · Line {ride.line} · {ride.minutes} min</Text>)}
      {rides?.length === 0 && <>
        <Image source={require('../../assets/images/rides/empty-route.png')} contentFit="cover" accessible={false} style={styles.illustration} />
        <Text>No completed rides yet.</Text>
      </>}
      <FeedbackPressable accessibilityRole="button" style={styles.button} onPress={() => router.push('/plan')}><Text style={styles.buttonLabel}>New ride</Text></FeedbackPressable>
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { alignItems: 'flex-start', gap: 16 },
  illustration: { width: '100%', height: 124, borderRadius: 18 },
  title: { ...typography.bigTitle, fontSize: 35, fontWeight: '900' },
  card: { padding: 14, backgroundColor: colors.surface, borderRadius: 14, width: '100%', fontWeight: '600' },
  button: { backgroundColor: colors.darkElevated, borderRadius: 24, paddingHorizontal: 18, paddingVertical: 13 },
  buttonLabel: { color: colors.white, fontWeight: '800' },
});
