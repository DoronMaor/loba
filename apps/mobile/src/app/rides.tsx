import { typeWeight } from '@/theme/typography';
import { Image } from 'expo-image';
import { useCallback, useState } from 'react';
import { useFocusEffect } from 'expo-router';
import { StyleSheet } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { colors } from '@/theme';
import type { Trip } from '@/api';
import { journeySessions } from '@/api/journey-sessions';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Screen } from '@/components/screen';

export default function RideHistory() {
  const [rides, setRides] = useState<Trip[]>();
  const [failed, setFailed] = useState(false);
  const [attempt, retry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setFailed(false);
    void journeySessions.listHistory().then((items) => { if (active) setRides(items); }).catch(() => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [attempt]));
  return (
    <Screen backFallback="/profile" title="My rides" contentStyle={styles.content}>
      {failed && <FeedbackPressable accessibilityRole="button" style={{minHeight:44,justifyContent:'center'}} onPress={() => retry(n => n + 1)}><Text>Couldn’t load rides. Retry</Text></FeedbackPressable>}
      {!failed && !rides && <Text>Loading rides…</Text>}
      {rides?.map((ride) => <Text key={ride.id} style={styles.card}>{ride.destination.name} · Line {ride.line} · {ride.minutes} min</Text>)}
      {!failed && rides?.length === 0 && <>
        <Image source={require('../../assets/images/rides/empty-route.png')} contentFit="cover" accessible={false} style={styles.illustration} />
        <Text>No completed rides yet. Finished rides appear here after you end a journey.</Text>
      </>}
    </Screen>
  );
}
const styles = StyleSheet.create({
  content: { alignItems: 'stretch', gap: 16 },
  illustration: { width: '100%', height: 124, borderRadius: 18 },
  card: { padding: 14, backgroundColor: colors.surface, borderRadius: 14, width: '100%', fontWeight: typeWeight.semibold },
});
