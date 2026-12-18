import { FeedbackPressable } from '@/components/feedback-pressable';
import { useEffect, useState, type ReactNode } from 'react';
import { ScrollView, StatusBar, StyleSheet, Text, View } from 'react-native';
import { router, useLocalSearchParams } from 'expo-router';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';

import { mockApi } from '@/api';
import { getJourneyPreview } from '@/api/journey';
import { BrandBadge, Wordmark } from '@/components/brand/wordmark';
import { Icon } from '@/components/icon';
import { HomeMap } from '@/features/home/home-map';

const green = '#72df95';
type Mode = 'zen' | 'map' | 'updates' | 'arrived';

function Ring({ size, children, color = green, complete = false }: {
  size: number; children: ReactNode; color?: string; complete?: boolean;
}) {
  return <View style={[styles.ring, { width: size, height: size }]}>
    <Svg width={size} height={size} viewBox="0 0 200 200" style={StyleSheet.absoluteFill}>
      <Circle cx="100" cy="100" r="86" stroke={complete ? color : '#333'} strokeWidth={complete ? 7 : 15} strokeDasharray={complete ? undefined : '74 16'} strokeLinecap="round" fill="none" />
      {!complete && <Circle cx="100" cy="100" r="86" stroke={color} strokeWidth="15" strokeDasharray="74 16 74 16 74 16 74 200" strokeLinecap="round" fill="none" rotation="67" origin="100,100" />}
    </Svg>
    {children}
  </View>;
}

function Button({ label, onPress, secondary = false }: { label: string; onPress: () => void; secondary?: boolean }) {
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={[styles.button, secondary && styles.secondary]}>
    <Text style={[styles.buttonLabel, secondary && styles.secondaryLabel]}>{label}</Text>
  </FeedbackPressable>;
}

function Timeline({ stops }: { stops: string[] }) {
  const visible = stops.length > 5 ? [...stops.slice(0, 4), stops[stops.length - 1]] : stops;
  return <View style={styles.timeline}>
    <View style={styles.timelineLine} />
    {visible.map((stop, index) => <View style={styles.timelineItem} key={index}>
      <View style={[styles.node, index < 2 && styles.passed, index === 2 && styles.current]}>
        {index < 2 && <Text style={styles.check}>✓</Text>}
      </View>
      <Text numberOfLines={2} style={styles.stopName}>{stop}</Text>
    </View>)}
  </View>;
}

export function JourneyScreen() {
  const { destinationId, routeId, origin, pickup, dropoff } = useLocalSearchParams<{
    destinationId?: string; routeId?: string; origin?: string; pickup?: string; dropoff?: string;
  }>();
  const [mode, setMode] = useState<Mode>('zen');
  const [updateIndex, setUpdateIndex] = useState(0);
  const [routeLine, setRouteLine] = useState<string>();
  const [acknowledgedUpdate, setAcknowledgedUpdate] = useState<string>();
  const [summaryMap, setSummaryMap] = useState(false);
  const [journey, setJourney] = useState<Awaited<ReturnType<typeof getJourneyPreview>>>();
  const [failed, setFailed] = useState(false);

  useEffect(() => {
    let active = true;
    void getJourneyPreview(destinationId, routeId, { origin, pickupMinutes: Number(pickup) || 0, dropoff: dropoff === '1' })
      .then((result) => {
        if (!active) return;
        setJourney(result);
        setFailed(!result);
      }, () => { if (active) setFailed(true); });
    return () => { active = false; };
  }, [destinationId, routeId, origin, pickup, dropoff]);

  if (!journey) return <SafeAreaView style={styles.screen}><View style={styles.center}>
    <Text style={styles.heading}>{failed ? 'Journey unavailable' : 'Loading journey…'}</Text>
    {failed && <Button label="Home" onPress={() => router.replace('/')} />}
  </View></SafeAreaView>;

  const { trip, scenario } = journey;
  const line = routeLine ?? trip.line;
  const info = scenario.disruptions[updateIndex];
  const stop = scenario.nextStop;
  const updateTitle = acknowledgedUpdate ?? 'Everything on track';

  function acknowledge(nextMode: Mode) {
    if (info.rerouteLine) setRouteLine(info.rerouteLine);
    setAcknowledgedUpdate(info.title);
    setUpdateIndex((updateIndex + 1) % scenario.disruptions.length);
    setMode(nextMode);
  }

  const isMap = mode === 'map';

  return <SafeAreaView style={[styles.screen, isMap && styles.mapScreen]}>
    <StatusBar barStyle={isMap ? 'dark-content' : 'light-content'} />
    <ScrollView contentContainerStyle={styles.content}>
      <View style={styles.header}>
        {isMap ? <BrandBadge /> : <Wordmark />}
        <Text style={[styles.arrival, isMap && styles.mapTime]}>
          {mode === 'arrived' ? scenario.actualArrival : mode === 'updates' ? info.time : `Arrive ${scenario.arrival}`}
        </Text>
      </View>

      {mode === 'zen' && <>
        <View style={styles.status}><Text style={styles.statusText}>●  {updateTitle}</Text></View>
        <View style={styles.center}>
          <Ring size={220}><Icon name="bus" size={75} color="#fff" /></Ring>
          <Text accessibilityRole="header" style={styles.heading}>Enjoy the ride</Text>
          <Text style={styles.caption}>{scenario.stops.length} stops · {scenario.minutesRemaining} min remaining</Text>
        </View>
        <FeedbackPressable accessibilityRole="button" onPress={() => setMode('map')} style={styles.stopCard}>
          <Text style={styles.lineChip}>{line}</Text>
          <View style={styles.stopCopy}><Text style={styles.cardTitle}>{stop}</Text><Text style={styles.caption}>Next stop</Text></View>
          <Text style={styles.caption}>›</Text>
        </FeedbackPressable>
        <Timeline stops={scenario.stops} />
        <Button label="Show journey" onPress={() => setMode('map')} />
        <Button label="Journey updates" onPress={() => setMode('updates')} secondary />
      </>}

      {mode === 'map' && <>
        <View style={styles.destination}>
          <View style={styles.stopCopy}><Text style={styles.statusText}>●  {summaryMap ? 'Arrived' : updateTitle}</Text><Text style={styles.cardTitle}>{trip.destination.name}</Text></View>
          <View><Text style={styles.small}>ARRIVAL</Text><Text style={styles.cardTitle}>{summaryMap ? scenario.actualArrival : scenario.arrival}</Text></View>
        </View>
        <View style={styles.map}>
          <HomeMap />
          <Svg width="100%" height="100%" viewBox="0 0 350 300" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path d="M32 295Q50 250 88 224T145 183Q197 155 207 124T264 88" stroke="#42bf62" strokeWidth="8" fill="none" strokeLinecap="round" />
            <Path d="M264 88L310 46" stroke="#df667c" strokeWidth="8" fill="none" strokeLinecap="round" />
            <Circle cx="143" cy="184" r="10" stroke="#fff" strokeWidth="4" fill="#42bf62" />
            <Circle cx="264" cy="88" r="7" stroke="#777" strokeWidth="2" fill="#fff" />
          </Svg>
          <Text style={styles.mapStop}>{summaryMap ? trip.destination.name : stop}</Text>
        </View>
        <View style={styles.routePanel}>
          <View style={styles.routeSummary}><Ring size={90}><Icon name="bus" size={28} color="#fff" /><Text style={styles.cardTitle}>{line}</Text></Ring>
            <View style={styles.stopCopy}><Text style={styles.statusText}>{summaryMap ? 'Trip complete' : 'On the way'}</Text><Text style={styles.cardTitle}>{summaryMap ? trip.destination.name : stop}</Text><Text style={styles.caption}>{summaryMap ? `${scenario.journeyTime} min journey` : `${scenario.minutesRemaining} min remaining`}</Text></View>
          </View>
          <Timeline stops={scenario.stops} />
          <Button label={summaryMap ? 'Back to arrival' : 'Return to Zen'} onPress={() => setMode(summaryMap ? 'arrived' : 'zen')} />
          {!summaryMap && <Button label="Finish preview ride" secondary onPress={() => { void mockApi.completeTrip({ ...trip, line }); setMode('arrived'); }} />}
        </View>
      </>}

      {mode === 'updates' && <>
        <View style={styles.center}>
          <Ring size={210} color={info.color}><Icon name="bus" size={73} color={info.color} /></Ring>
          <Text accessibilityRole="header" style={styles.heading}>{info.title}</Text>
          <Text style={styles.caption}>{info.detail}</Text>
        </View>
        <View style={styles.summary}><Text style={[styles.small, { color: info.color }]}>NEXT ACTION</Text><Text style={styles.cardTitle}>{info.action}</Text></View>
        <Button label="OK" onPress={() => acknowledge('zen')} />
        <Button label="Show updated journey" secondary onPress={() => acknowledge('map')} />
      </>}

      {mode === 'arrived' && <>
        <View style={styles.center}>
          <Ring size={210} complete>
            <Svg width={75} height={75} viewBox="0 0 48 48"><Path d="M24 46S9 30 9 19a15 15 0 1 1 30 0C39 30 24 46 24 46ZM17 19l5 5 9-9" stroke={green} strokeWidth="3" strokeLinecap="round" fill="none" /></Svg>
          </Ring>
          <Text style={styles.statusText}>A R R I V E D</Text>
          <Text accessibilityRole="header" style={styles.heading}>{trip.destination.name}</Text>
          <Text style={styles.caption}>{trip.destination.detail}</Text>
        </View>
        <View style={styles.summary}>
          <View style={styles.routeSummary}><View><Text style={styles.small}>EXPECTED</Text><Text style={styles.caption}>{scenario.arrival}</Text></View>
            <Text style={styles.caption}>→</Text><View><Text style={styles.small}>ACTUAL ARRIVAL</Text><Text style={styles.cardTitle}>{scenario.actualArrival}</Text></View>
          </View>
          <Text style={styles.statusText}>{scenario.arrivalSummary}</Text>
        </View>
        <View style={styles.routeSummary}>
          <View style={styles.stopCopy}><Text style={styles.cardTitle}>{scenario.journeyTime} min</Text><Text style={styles.caption}>Journey time</Text></View>
          <Button label="View journey" secondary onPress={() => { setSummaryMap(true); setMode('map'); }} />
        </View>
        <Button label="Done" onPress={() => router.replace('/')} />
      </>}
    </ScrollView>
  </SafeAreaView>;
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#111212' },
  mapScreen: { backgroundColor: '#edf0e8' },
  content: { width: '100%', maxWidth: 480, alignSelf: 'center', padding: 20, gap: 18 },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between', gap: 12 },
  arrival: { color: '#efefee', fontSize: 16, fontWeight: '500' },
  mapTime: { color: '#161716' },
  status: { alignSelf: 'center', borderWidth: 1, borderColor: '#35473e', backgroundColor: '#19241e', borderRadius: 26, paddingHorizontal: 14, paddingVertical: 8 },
  statusText: { color: green, fontWeight: '600' },
  center: { alignItems: 'center', gap: 8, paddingVertical: 10 },
  ring: { alignItems: 'center', justifyContent: 'center' },
  heading: { color: '#fff', fontSize: 33, fontWeight: '800', textAlign: 'center' },
  caption: { color: '#b9b9b9', fontSize: 15 },
  stopCard: { minHeight: 62, padding: 10, borderColor: '#383838', borderTopWidth: 1, borderBottomWidth: 1, flexDirection: 'row', alignItems: 'center', gap: 12 },
  stopCopy: { flex: 1, gap: 4 },
  lineChip: { color: '#fff', backgroundColor: '#245b97', paddingVertical: 8, paddingHorizontal: 13, borderRadius: 10, fontSize: 19, fontWeight: '700' },
  cardTitle: { fontSize: 20, color: '#fff', fontWeight: '700' },
  timeline: { position: 'relative', flexDirection: 'row', justifyContent: 'space-between', gap: 2, marginVertical: 10 },
  timelineLine: { position: 'absolute', top: 9, left: '8%', right: '8%', height: 3, backgroundColor: '#555' },
  timelineItem: { flex: 1, alignItems: 'center', gap: 7 },
  node: { width: 18, height: 18, borderRadius: 9, backgroundColor: '#656565', alignItems: 'center', justifyContent: 'center' },
  passed: { backgroundColor: green },
  current: { borderColor: green, borderWidth: 3, backgroundColor: '#fff' },
  check: { color: '#112419', fontWeight: '800', fontSize: 12 },
  stopName: { color: '#b9b9b9', textAlign: 'center', fontSize: 12 },
  button: { minHeight: 50, borderRadius: 26, backgroundColor: '#fafafa', justifyContent: 'center', alignItems: 'center', paddingHorizontal: 16 },
  buttonLabel: { color: '#171717', fontWeight: '800', fontSize: 16 },
  secondary: { backgroundColor: 'transparent' },
  secondaryLabel: { color: '#aaa' },
  destination: { backgroundColor: '#151616', borderRadius: 18, padding: 16, flexDirection: 'row', gap: 12, alignItems: 'center' },
  map: { height: 290, borderRadius: 18, overflow: 'hidden' },
  mapStop: { position: 'absolute', right: 13, top: '34%', color: '#121212', backgroundColor: '#fff', borderRadius: 12, padding: 8, fontWeight: '800' },
  routePanel: { backgroundColor: '#151616', padding: 16, borderRadius: 20, gap: 14 },
  routeSummary: { flexDirection: 'row', alignItems: 'center', gap: 15 },
  small: { color: '#b9b9b9', fontSize: 11, marginBottom: 4 },
  summary: { backgroundColor: '#262727', borderRadius: 16, padding: 16, gap: 12 },
});
