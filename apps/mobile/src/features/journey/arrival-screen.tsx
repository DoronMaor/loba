import { useCallback } from 'react';
import { useFocusEffect } from 'expo-router';
import { BackHandler, ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import { Wordmark } from '@/components/brand/wordmark';
import { FeedbackPressable } from '@/components/feedback-pressable';
import type { ArrivalSummary } from './active-journey-context';

export function ArrivalScreen({ arrival, onDone }: { arrival: ArrivalSummary; onDone: () => void }) {
  useFocusEffect(useCallback(() => {
    const subscription = BackHandler.addEventListener('hardwareBackPress', () => {
      onDone();
      return true;
    });
    return () => subscription.remove();
  }, [onDone]));

  return (
    <SafeAreaView style={styles.screen}>
      <StatusBar barStyle="light-content" />
      <ScrollView contentContainerStyle={styles.content}>
        <Wordmark />
        <View style={styles.hero}>
          <View style={styles.ring}><Text accessible={false} style={styles.check}>✓</Text></View>
          <Text accessibilityRole="header" style={styles.heading}>Arrived</Text>
          <Text style={styles.destination}>{arrival.destination}</Text>
          <Text style={styles.detail}>{arrival.detail}</Text>
        </View>
        <View style={styles.summary}>
          <View><Text style={styles.detail}>Expected</Text><Text style={styles.value}>{arrival.expected}</Text></View>
          <View><Text style={styles.detail}>Arrived</Text><Text style={styles.value}>{arrival.actual}</Text></View>
          <View><Text style={styles.detail}>Journey time</Text><Text style={styles.value}>{arrival.minutes} min</Text></View>
        </View>
        <FeedbackPressable accessibilityRole="button" style={styles.done} onPress={onDone}>
          <Text style={styles.doneText}>Done</Text>
        </FeedbackPressable>
      </ScrollView>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111212' },
  content: { flexGrow: 1, width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, gap: 20 },
  hero: { alignItems: 'center', justifyContent: 'center', flexGrow: 1, gap: 10, paddingVertical: 14 },
  ring: { width: 120, height: 120, borderRadius: 60, borderWidth: 4, borderColor: '#72df95', alignItems: 'center', justifyContent: 'center' },
  check: { color: '#72df95', fontSize: 52, fontWeight: '800' },
  heading: { color: '#fff', fontSize: 34, fontWeight: '800' },
  destination: { color: '#fff', fontSize: 20, fontWeight: '700', textAlign: 'center' },
  detail: { color: '#b9c3bc', fontSize: 13 },
  summary: { flexDirection: 'row', flexWrap: 'wrap', justifyContent: 'space-between', gap: 14, borderRadius: 16, padding: 16, backgroundColor: '#222823' },
  value: { color: '#fff', fontSize: 16, fontWeight: '700', marginTop: 4 },
  done: { minHeight: 50, borderRadius: 24, backgroundColor: '#fafafa', alignItems: 'center', justifyContent: 'center' },
  doneText: { color: '#171717', fontSize: 16, fontWeight: '800' },
});
