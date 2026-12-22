import { typeWeight } from '@/theme/typography';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { colors } from '@/theme';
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
    <Screen backFallback="/profile" title="My rides" contentStyle={styles.content}>
      {rides?.map((ride) => <Text key={ride.id} style={styles.card}>{ride.destination.name} · Line {ride.line} · {ride.minutes} min</Text>)}
      {rides?.length === 0 && <>
        <Image source={require('../../assets/images/rides/empty-route.png')} contentFit="cover" accessible={false} style={styles.illustration} />
        <Text>No completed rides yet.</Text>
      </>}
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { alignItems: 'flex-start', gap: 16 },
  illustration: { width: '100%', height: 124, borderRadius: 18 },
  card: { padding: 14, backgroundColor: colors.surface, borderRadius: 14, width: '100%', fontWeight: typeWeight.semibold },
});
