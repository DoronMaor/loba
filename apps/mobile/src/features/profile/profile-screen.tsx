import { forwardChevron } from '@/theme/interface-locale';
import { ServiceBadge } from '@/components/service-badge';
import { IllustratedMap } from '@/features/home/home-map';
import { typeSize, typeWeight } from '@/theme/typography';
import { colors } from '@/theme';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Svg, { Circle, Path } from 'react-native-svg';
import { profileApi } from '@/api/profile';
import { useRiderProfile } from './use-rider-profile';
import { transitApi } from '@/api/transit';
import { BackButton } from '@/components/back-button';
import { Wordmark } from '@/components/brand/wordmark';
import { Screen } from '@/components/screen';
import { mockApi } from '@/api';
import type { SavedPlaces } from '@/api/saved-place-store';



export function ProfileScreen() {
  const { profile, error, reload } = useRiderProfile();
  const [places, setPlaces] = useState<SavedPlaces>();
  useFocusEffect(useCallback(() => {
    let active = true;
    void mockApi.getSavedPlaces().then(data => { if (active) setPlaces(data); },
      () => { if (active) setPlaces(undefined); });
    return () => { active = false; };
  }, []));
  return (
    <Screen
      header={<Text style={styles.avatar}>◎</Text>}
      title={<>Your loba<Text style={styles.green}>.</Text></>}
      subtitle="Personalized for the way you move."
      contentStyle={styles.container}
    >
        <FeedbackPressable accessibilityRole="button" onPress={() => router.push('/profile/privacy')} style={styles.intelligence}>
          <Text style={styles.eyebrow}>PERSONAL INTELLIGENCE</Text>
          <View style={styles.paceRow}>
            <View style={styles.pace}>
              <Text style={styles.speed}>{profile?.learning ? profile.walkingPace ?? '—' : '—'}</Text>
              <Text style={styles.white}>km/h</Text>
            </View>
            <View style={styles.grow}>
              <Text style={styles.cardTitle}>Your walking pace</Text>
              <Text style={styles.muted}>{profile?.walkingPace != null ? 'Learned from your journeys.' : 'No learned pace yet.'}</Text>
              <Text style={styles.green}>{profile?.learning ? 'Personalization active' : 'Personalization off'}</Text>
            </View>
          </View>
        </FeedbackPressable>
        {error && <Preference label={error + ' Retry'} onPress={reload} />}
        <Preference label="My rides" onPress={() => router.push('/rides')} />
        <Text accessibilityRole="header" style={styles.section}>Your network</Text>
        <Text style={styles.subtitle}>Saved places · schematic</Text>
        <View style={styles.network}>
          <IllustratedMap />
          <Svg width="100%" height="100%" viewBox="0 0 340 105" preserveAspectRatio="none" style={StyleSheet.absoluteFill}>
            <Path opacity={places?.work && places?.home ? 1 : 0.25} d="M62 43 210 65 275 43" fill="none" stroke={colors.accent} strokeDasharray="7 5" strokeWidth={3} />
            <Circle opacity={places?.home ? 1 : 0.35} cx={62} cy={43} r={8} fill={colors.accent} stroke={colors.surface} strokeWidth={3} />
            <Circle opacity={places?.work ? 1 : 0.35} cx={275} cy={43} r={8} fill={colors.accent} stroke={colors.surface} strokeWidth={3} />
          </Svg>
          <View style={styles.networkLabels}>
            <Text numberOfLines={1} style={styles.chip}>Home: {places?.home?.name ?? 'Not set'}</Text>
            <Text numberOfLines={1} style={styles.chip}>Work: {places?.work?.name ?? 'Not set'}</Text>
          </View>
        </View>
        <View style={styles.networkStats}>
          <View style={styles.grow}>
            <Text style={styles.rowTitle}>Favorite lines</Text>
            <View style={styles.lineRow}>{profile?.favoriteLines.map((line) => (
              <FeedbackPressable accessibilityRole="button" key={line} style={{minHeight:44,minWidth:44,justifyContent:'center'}} onPress={() => router.push({ pathname: '/lines/[id]', params: { id: line } })}>
                <FavoriteBadge id={line} />
              </FeedbackPressable>
            ))}</View>
          </View>
          <View style={styles.grow}><Text style={styles.rowTitle}>Saved stations</Text><Text style={styles.section}>{profile?.favoriteStations.length ?? '—'}</Text></View>
        </View>
        <Text accessibilityRole="header" style={styles.section}>Preferences</Text>
        <Preference label="Travel needs" value="Not configured" />
        <Preference label="Notifications" value="Not connected" />
        <Preference label="Language" value="English" />
        <Preference label="Privacy & data" onPress={() => router.push('/profile/privacy')} />
        <Preference label="Font licenses" onPress={() => router.push('/profile/font-licenses')} />
        <Preference label="Help & feedback" value="Not connected" />
    </Screen>
  );
}

export function PrivacyScreen() {
  const { profile, busy, error, save, reload } = useRiderProfile();
  const learning = profile?.learning ?? false;
  const [requested,setRequested] = useState<boolean>();
  const update = (enabled: boolean) => {
    setRequested(enabled);
    void save(() => profileApi.setLearning(enabled));
  };
  const retry = () => { if (profile && requested !== undefined) update(requested); else reload(); };
  return (
    <Screen dark showBack={false} header={<><Wordmark size={29} /><BackButton floating={false} dark accessibilityLabel="Go back" fallbackHref="/profile" /></>} contentStyle={styles.container}>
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
            <View style={styles.grow}><Text style={styles.rowTitleLight}>Personalized learning</Text><Text style={styles.muted}>{!profile ? busy ? 'Loading…' : 'Unavailable' : learning ? 'Enabled' : 'Disabled'}</Text></View>
            <Switch accessibilityLabel="Personalized learning" disabled={busy || !profile} value={learning} onValueChange={update} trackColor={{ true: colors.accentBright }} />
          </View>
          <Text style={styles.muted}>{learning ? 'Journey estimates adapt to your habits over time.' : 'Journey estimates use default walking assumptions.'}</Text>
        </View>
        {error && <Preference dark label={error + ' Retry'} onPress={retry} />}
        <Text style={styles.muted}>You can change this preference anytime. This preview uses simulated data.</Text>
        <FeedbackPressable accessibilityRole="button" style={styles.continue} onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')}>
          <Text style={styles.rowTitle}>Continue</Text>
        </FeedbackPressable>
    </Screen>
  );
}

function FavoriteBadge({id}:{id:string}) {
  const line=transitApi.getLine(id);
  return line ? <ServiceBadge mode={line.mode} line={id}/> : <Text style={styles.rowTitle}>{id}</Text>;
}
function Preference({ label, value, onPress, dark }: { label: string; value?: string; onPress?: () => void; dark?: boolean }) {
  if (!onPress) return <View style={styles.preference}><Text style={[styles.rowTitle,styles.grow]}>{label}</Text><Text style={styles.subtitle}>{value}</Text></View>;
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={styles.preference}><Text style={[dark ? styles.rowTitleLight : styles.rowTitle, styles.grow]}>{label}</Text>{value && <Text style={styles.subtitle}>{value}</Text>}<Text style={[styles.arrow,dark && styles.white]}>{forwardChevron()}</Text></FeedbackPressable>;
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
  chip: { maxWidth: '48%', backgroundColor: colors.surface, paddingHorizontal: 13, paddingVertical: 6, borderRadius: 8, fontWeight: typeWeight.extrabold },
  networkStats: { flexDirection: 'row', backgroundColor: colors.surfaceMuted, borderRadius: 18, padding: 16, gap: 12 },
  rowTitle: { fontSize: typeSize.body, color: colors.dark, fontWeight: typeWeight.bold },
  rowTitleLight: { fontSize: typeSize.cardTitle, color: colors.surface, fontWeight: typeWeight.bold },
  lineRow: { flexWrap: 'wrap', flexDirection: 'row', gap: 5 },
  line: { color: colors.surface, paddingHorizontal: 9, paddingVertical: 5, borderRadius: 7, fontWeight: typeWeight.extrabold },
  preference: { minHeight: 44, flexDirection: 'row', alignItems: 'center', gap: 9, borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: colors.controlBorder },
  arrow: { fontSize: typeSize.title, color: colors.inkMuted },
  shield: { alignSelf: 'center', marginVertical: 20 },
  privacyCard: { borderRadius: 18, padding: 14, backgroundColor: colors.darkCard, gap: 12 },
  continue: { borderRadius: 28, backgroundColor: colors.bgNeutral, padding: 16, alignItems: 'center', marginTop: 9 },
});
