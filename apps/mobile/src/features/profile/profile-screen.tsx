import { FeedbackPressable } from '@/components/feedback-pressable';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { ScrollView, StyleSheet, Switch, Text, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Circle, Path } from 'react-native-svg';
import { mockApi } from '@/api';
import { Wordmark } from '@/components/brand/wordmark';
import { HomeMap } from '@/features/home/home-map';

type Profile = Awaited<ReturnType<typeof mockApi.getProfile>>;

export function ProfileScreen() {
  const [profile, setProfile] = useState<Profile>();
  const [notice, setNotice] = useState<string>();
  useFocusEffect(useCallback(() => {
    let active = true;
    void mockApi.getProfile().then((value) => { if (active) setProfile(value); });
    return () => { active = false; };
  }, []));

  return (
    <SafeAreaView style={styles.light}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}>
          <Back />
          <Text style={styles.avatar}>D</Text>
        </View>
        <Text accessibilityRole="header" style={styles.title}>Your loba<Text style={styles.green}>.</Text></Text>
        <Text style={styles.subtitle}>Personalized for the way you move.</Text>
        <FeedbackPressable accessibilityRole="button" onPress={() => router.push('/profile/privacy')} style={styles.intelligence}>
          <Text style={styles.eyebrow}>PERSONAL INTELLIGENCE</Text>
          <View style={styles.paceRow}>
            <View style={styles.pace}>
              <Text style={styles.speed}>{profile?.learning ? profile.walkingPace : '—'}</Text>
              <Text style={styles.white}>km/h</Text>
            </View>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>Your walking pace</Text>
              <Text style={styles.muted}>Learned from your journeys.</Text>
              <Text style={styles.green}>{profile?.learning ? 'Personalization active' : 'Personalization off'}</Text>
            </View>
          </View>
        </FeedbackPressable>
        <Text accessibilityRole="header" style={styles.section}>Your network</Text>
        <View style={styles.network}>
          <HomeMap />
          <Svg width="100%" height="100%" viewBox="0 0 340 105" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path d="M62 43 210 65 275 43" fill="none" stroke="#2588e8" strokeDasharray="7 5" strokeWidth={3} />
            <Circle cx={62} cy={43} r={8} fill="#245b36" stroke="white" strokeWidth={3} />
            <Circle cx={275} cy={43} r={8} fill="#245b36" stroke="white" strokeWidth={3} />
          </Svg>
          <View style={styles.networkLabels}><Text style={styles.chip}>Home</Text><Text style={styles.chip}>Work</Text></View>
        </View>
        <View style={styles.networkStats}>
          <View style={styles.grow}>
            <Text style={styles.rowTitle}>Favorite lines</Text>
            <View style={styles.lineRow}>{profile?.favoriteLines.map((line) => (
              <FeedbackPressable accessibilityRole="button" key={line} onPress={() => router.push({ pathname: '/lines/[id]', params: { id: line } })}>
                <Text style={[styles.line, line === '82' && styles.redLine]}>{line}</Text>
              </FeedbackPressable>
            ))}</View>
          </View>
          <View style={styles.grow}><Text style={styles.rowTitle}>Saved stations</Text><Text style={styles.section}>{profile?.savedStations ?? '—'}</Text></View>
        </View>
        <Text accessibilityRole="header" style={styles.section}>Preferences</Text>
        <Preference label="Travel needs" value="Accessibility" onPress={() => setNotice('Accessibility preferences are not configured in this preview.')} />
        <Preference label="Notifications" value="Journey alerts" onPress={() => setNotice('Device notifications are not connected.')} />
        <Preference label="Language" value="English" onPress={() => setNotice('This preview is in English.')} />
        <Preference label="Privacy & data" onPress={() => router.push('/profile/privacy')} />
        <Preference label="Help & feedback" onPress={() => setNotice('Help and feedback are not connected in this preview.')} />
        {notice && <Text accessibilityLiveRegion="polite" style={styles.subtitle}>{notice}</Text>}
      </ScrollView>
    </SafeAreaView>
  );
}

export function PrivacyScreen() {
  const [learning, setLearning] = useState(false);
  useFocusEffect(useCallback(() => {
    let active = true;
    void mockApi.getProfile().then((value) => { if (active) setLearning(value.learning); });
    return () => { active = false; };
  }, []));
  function update(value: boolean) {
    setLearning(value);
    void mockApi.setLearning(value);
  }
  return (
    <SafeAreaView style={styles.dark}>
      <ScrollView contentContainerStyle={styles.container}>
        <View style={styles.header}><Wordmark size={29} /><Back dark /></View>
        <View style={styles.shield}>
          <Svg width={150} height={150} viewBox="0 0 150 150">
            <Circle cx={75} cy={75} r={66} stroke="#69cc88" fill="none" strokeWidth={5} strokeDasharray="57 9" />
            <Path d="M75 41 105 53v26c0 17-12 28-30 37-18-9-30-20-30-37V53Z M62 69h26v22H62Z M67 69v-8a8 8 0 0 1 16 0v8" fill="none" stroke="white" strokeWidth={3} strokeLinejoin="round" />
          </Svg>
        </View>
        <Text accessibilityRole="header" style={styles.cardTitle}>Your journey. Your privacy.</Text>
        <Text style={styles.muted}>loba can learn your walking pace and travel habits to improve your journeys.</Text>
        <View style={styles.privacyCard}>
          <View style={styles.header}>
            <View style={styles.grow}><Text style={styles.rowTitleLight}>Personalized learning</Text><Text style={styles.muted}>{learning ? 'Enabled' : 'Disabled'}</Text></View>
            <Switch accessibilityLabel="Personalized learning" value={learning} onValueChange={update} trackColor={{ true: '#69cc88' }} />
          </View>
          <Text style={styles.muted}>{learning ? 'Journey estimates adapt to your habits over time.' : 'Journey estimates use default walking assumptions.'}</Text>
        </View>
        <Text style={styles.muted}>You can change this preference anytime. This preview uses sample data.</Text>
        <FeedbackPressable accessibilityRole="button" style={styles.continue} onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')}>
          <Text style={styles.rowTitle}>Continue</Text>
        </FeedbackPressable>
      </ScrollView>
    </SafeAreaView>
  );
}

export function Back({ dark = false }: { dark?: boolean }) {
  return <FeedbackPressable accessibilityRole="button" accessibilityLabel="Go back" style={styles.back} onPress={() => router.canGoBack() ? router.back() : router.replace('/')}><Text style={[styles.chevron, dark && styles.white]}>‹</Text></FeedbackPressable>;
}
function Preference({ label, value, onPress }: { label: string; value?: string; onPress: () => void }) {
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={styles.preference}><Text style={[styles.rowTitle, styles.grow]}>{label}</Text>{value && <Text style={styles.subtitle}>{value}</Text>}<Text style={styles.arrow}>›</Text></FeedbackPressable>;
}
const styles = StyleSheet.create({
  light: { flex: 1, backgroundColor: '#f7f6f5' },
  dark: { flex: 1, backgroundColor: '#202020' },
  container: { paddingHorizontal: 18, paddingBottom: 28, gap: 14, width: '100%', maxWidth: 490, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  chevron: { fontSize: 36, color: '#151515' },
  avatar: { borderRadius: 23, height: 44, width: 44, backgroundColor: '#e2e2e2', textAlign: 'center', textAlignVertical: 'center', lineHeight: 44, fontWeight: '800' },
  title: { color: '#101111', fontSize: 40, fontWeight: '900', letterSpacing: -1.9 },
  subtitle: { color: '#525252', fontSize: 15 },
  green: { color: '#68d57d', fontWeight: '600' },
  white: { color: '#fff' },
  intelligence: { borderRadius: 20, backgroundColor: '#202020', padding: 16, gap: 12 },
  eyebrow: { color: '#cecece', fontWeight: '600', letterSpacing: 1 },
  paceRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pace: { width: 100, height: 100, borderRadius: 50, borderColor: '#6ddd80', borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  speed: { color: 'white', fontSize: 32, fontWeight: '800' },
  cardTitle: { color: 'white', fontSize: 22, fontWeight: '800' },
  muted: { color: '#d4d4d4', fontSize: 15, lineHeight: 22 },
  grow: { flex: 1, gap: 5 },
  section: { fontSize: 22, color: '#111', fontWeight: '800' },
  network: { height: 108, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end' },
  networkLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: '12%', paddingBottom: 12 },
  chip: { backgroundColor: 'white', paddingHorizontal: 13, paddingVertical: 6, borderRadius: 8, fontWeight: '800' },
  networkStats: { flexDirection: 'row', backgroundColor: '#ecebeb', borderRadius: 18, padding: 16, gap: 12 },
  rowTitle: { fontSize: 15, color: '#171717', fontWeight: '700' },
  rowTitleLight: { fontSize: 16, color: 'white', fontWeight: '700' },
  lineRow: { flexDirection: 'row', gap: 5 },
  line: { backgroundColor: '#286fb3', color: 'white', paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, fontWeight: '800' },
  redLine: { backgroundColor: '#a83140' },
  preference: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: '#bcbcbc' },
  arrow: { fontSize: 24, color: '#555' },
  shield: { alignSelf: 'center', marginVertical: 20 },
  privacyCard: { borderRadius: 18, padding: 14, backgroundColor: '#303030', gap: 12 },
  continue: { borderRadius: 28, backgroundColor: '#fafafa', padding: 16, alignItems: 'center', marginTop: 9 },
});
