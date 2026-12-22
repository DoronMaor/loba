import { AnimatedAppText } from '@/components/animated-app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { colors } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import Svg, { Circle, Path } from 'react-native-svg';
import { useMorph } from '@/animations/use-morph';
import { mockApi } from '@/api';
import { transitApi } from '@/api/transit';
import { BackButton } from '@/components/back-button';
import { Wordmark } from '@/components/brand/wordmark';
import { Screen } from '@/components/screen';
import { HomeMap } from '@/features/home/home-map';

type Profile = Awaited<ReturnType<typeof mockApi.getProfile>>;

export function ProfileScreen() {
  const [profile, setProfile] = useState<Profile>();
  const [notice, setNotice] = useState<string>();
  const morph = useMorph();
  useFocusEffect(useCallback(() => {
    let active = true;
    void mockApi.getProfile().then((value) => { if (active) setProfile(value); });
    return () => { active = false; };
  }, []));

  return (
    <Screen
      header={<Text style={styles.avatar}>D</Text>}
      title={<>Your loba<Text style={styles.green}>.</Text></>}
      subtitle="Personalized for the way you move."
      contentStyle={styles.container}
    >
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
        <Preference label="My rides" onPress={() => router.push('/rides')} />
        <Text accessibilityRole="header" style={styles.section}>Your network</Text>
        <View style={styles.network}>
          <HomeMap interactive={false} />
          <Svg width="100%" height="100%" viewBox="0 0 340 105" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path d="M62 43 210 65 275 43" fill="none" stroke={colors.accent} strokeDasharray="7 5" strokeWidth={3} />
            <Circle cx={62} cy={43} r={8} fill={colors.accent} stroke={colors.surface} strokeWidth={3} />
            <Circle cx={275} cy={43} r={8} fill={colors.accent} stroke={colors.surface} strokeWidth={3} />
          </Svg>
          <View style={styles.networkLabels}><Text style={styles.chip}>Home</Text><Text style={styles.chip}>Work</Text></View>
        </View>
        <View style={styles.networkStats}>
          <View style={styles.grow}>
            <Text style={styles.rowTitle}>Favorite lines</Text>
            <View style={styles.lineRow}>{profile?.favoriteLines.map((line) => (
              <FeedbackPressable accessibilityRole="button" key={line} onPress={() => router.push({ pathname: '/lines/[id]', params: { id: line } })}>
                <Text style={[styles.line, { backgroundColor: transitApi.getLine(line)?.color ?? colors.inkMuted }]}>{line}</Text>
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
        <Preference label="Font licenses" onPress={() => router.push('/profile/font-licenses')} />
        <Preference label="Help & feedback" onPress={() => setNotice('Help and feedback are not connected in this preview.')} />
        {notice && <AnimatedAppText entering={morph.entering} exiting={morph.exiting} accessibilityLiveRegion="polite" style={styles.subtitle}>{notice}</AnimatedAppText>}
    </Screen>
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
    <Screen dark showBack={false} header={<><Wordmark size={29} /><Back dark /></>} contentStyle={styles.container}>
        <View style={styles.shield}>
          <Svg width={150} height={150} viewBox="0 0 150 150">
            <Circle cx={75} cy={75} r={66} stroke={colors.accentBright} fill="none" strokeWidth={5} strokeDasharray="57 9" />
            <Path d="M75 41 105 53v26c0 17-12 28-30 37-18-9-30-20-30-37V53Z M62 69h26v22H62Z M67 69v-8a8 8 0 0 1 16 0v8" fill="none" stroke={colors.surface} strokeWidth={3} strokeLinejoin="round" />
          </Svg>
        </View>
        <Text accessibilityRole="header" style={styles.cardTitle}>Your journey. Your privacy.</Text>
        <Text style={styles.muted}>loba can learn your walking pace and travel habits to improve your journeys.</Text>
        <View style={styles.privacyCard}>
          <View style={styles.header}>
            <View style={styles.grow}><Text style={styles.rowTitleLight}>Personalized learning</Text><Text style={styles.muted}>{learning ? 'Enabled' : 'Disabled'}</Text></View>
            <Switch accessibilityLabel="Personalized learning" value={learning} onValueChange={update} trackColor={{ true: colors.accentBright }} />
          </View>
          <Text style={styles.muted}>{learning ? 'Journey estimates adapt to your habits over time.' : 'Journey estimates use default walking assumptions.'}</Text>
        </View>
        <Text style={styles.muted}>You can change this preference anytime. This preview uses simulated data.</Text>
        <FeedbackPressable accessibilityRole="button" style={styles.continue} onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')}>
          <Text style={styles.rowTitle}>Continue</Text>
        </FeedbackPressable>
    </Screen>
  );
}

export function Back({ dark = false }: { dark?: boolean }) {
  return <BackButton floating={false} dark={dark} accessibilityLabel="Go back" />;
}
function Preference({ label, value, onPress }: { label: string; value?: string; onPress: () => void }) {
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={styles.preference}><Text style={[styles.rowTitle, styles.grow]}>{label}</Text>{value && <Text style={styles.subtitle}>{value}</Text>}<Text style={styles.arrow}>›</Text></FeedbackPressable>;
}
const styles = StyleSheet.create({
  light: { flex: 1, backgroundColor: colors.bg },
  dark: { flex: 1, backgroundColor: colors.ink },
  container: { paddingHorizontal: 18, paddingBottom: 28, gap: 14, width: '100%', maxWidth: 490, alignSelf: 'center' },
  header: { flexDirection: 'row', alignItems: 'center', justifyContent: 'space-between' },
  back: { minHeight: 44, minWidth: 44, alignItems: 'center', justifyContent: 'center' },
  chevron: { fontSize: typeSize.hero, color: colors.dark },
  avatar: { borderRadius: 23, height: 44, width: 44, backgroundColor: colors.border, textAlign: 'center', textAlignVertical: 'center', lineHeight: 44, fontWeight: typeWeight.extrabold },
  title: { color: colors.dark, fontSize: typeSize.heroLarge, fontWeight: typeWeight.heavy, letterSpacing: -1.9 },
  subtitle: { color: colors.inkMuted, fontSize: typeSize.body },
  green: { color: colors.accentBright, fontWeight: typeWeight.semibold },
  white: { color: colors.surface },
  intelligence: { borderRadius: 20, backgroundColor: colors.ink, padding: 16, gap: 12 },
  eyebrow: { color: colors.onDarkMuted, fontWeight: typeWeight.semibold, letterSpacing: 1 },
  paceRow: { flexDirection: 'row', alignItems: 'center', gap: 14 },
  pace: { width: 100, height: 100, borderRadius: 50, borderColor: colors.accentBright, borderWidth: 5, alignItems: 'center', justifyContent: 'center' },
  speed: { color: colors.surface, fontSize: typeSize.bigTitle, fontWeight: typeWeight.extrabold },
  cardTitle: { color: colors.surface, fontSize: typeSize.headingLarge, fontWeight: typeWeight.extrabold },
  muted: { color: colors.onDarkMuted, fontSize: typeSize.body, lineHeight: 22 },
  grow: { flex: 1, gap: 5 },
  section: { fontSize: typeSize.headingLarge, color: colors.dark, fontWeight: typeWeight.extrabold },
  network: { height: 108, borderRadius: 18, overflow: 'hidden', justifyContent: 'flex-end' },
  networkLabels: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: '12%', paddingBottom: 12 },
  chip: { backgroundColor: colors.surface, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 8, fontWeight: typeWeight.extrabold },
  networkStats: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 18, padding: 16, gap: 12 },
  rowTitle: { fontSize: typeSize.body, color: colors.dark, fontWeight: typeWeight.bold },
  rowTitleLight: { fontSize: typeSize.cardTitle, color: colors.surface, fontWeight: typeWeight.bold },
  lineRow: { flexDirection: 'row', gap: 5 },
  line: { color: colors.surface, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, fontWeight: typeWeight.extrabold },
  preference: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.controlBorder },
  arrow: { fontSize: typeSize.title, color: colors.inkMuted },
  shield: { alignSelf: 'center', marginVertical: 20 },
  privacyCard: { borderRadius: 18, padding: 14, backgroundColor: colors.darkCard, gap: 12 },
  continue: { borderRadius: 28, backgroundColor: colors.bgNeutral, padding: 16, alignItems: 'center', marginTop: 9 },
});
