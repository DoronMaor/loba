import { forwardChevron, interfaceIsRTL } from '@/theme/interface-locale';
import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t } from '@/components/fold-atlas';
import { ServiceBadge } from '@/components/service-badge';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { BackButton } from '@/components/back-button';
import { Screen } from '@/components/screen';
import { atlas } from '@/theme';
import { mockApi } from '@/api';
import { profileApi } from '@/api/profile';
import { transitApi } from '@/api/transit';
import type { SavedPlaces } from '@/api/saved-place-store';
import { useRiderProfile } from './use-rider-profile';

export function ProfileScreen() {
  const { profile, error, reload } = useRiderProfile();
  const [places, setPlaces] = useState<SavedPlaces>();
  const [placeError, setPlaceError] = useState(false);
  const [attempt, retry] = useState(0);
  useFocusEffect(useCallback(() => {
    let active = true;
    setPlaceError(false);
    void mockApi.getSavedPlaces().then(data => { if (active) setPlaces(data); },
      () => { if (active) setPlaceError(true); });
    return () => { active = false; };
  }, [attempt]));
  return <Screen contentStyle={styles.container}>
    <AtlasHeading eyebrow={t('Rider notebook','פנקס הנסיעות')} title={t('Your places','המקומות שלך')} />
    {(['home','work'] as const).map(key => <AtlasFact key={key}
      label={key === 'home' ? t('Home','בית') : t('Work','עבודה')}
      value={places?.[key]?.name ?? (placeError ? t('Unavailable','לא זמין') : places ? t('Not set','לא הוגדר') : t('Loading…','בטעינה…'))} />)}
    {placeError && <AtlasAction secondary label={t('Retry saved places','טעינה מחדש של המקומות')} onPress={() => retry(n => n + 1)} />}
    <Preference label={t('My rides','הנסיעות שלי')} onPress={() => router.push('/rides')} />
    <AtlasHeading compact title={t('Favorites','מועדפים')} />
    {error && <AtlasAction secondary label={error + t(' Retry',' ניסיון חוזר')} onPress={reload} />}
    {!profile && !error && <AtlasNote>{t('Loading favorites…','המועדפים בטעינה…')}</AtlasNote>}
    {profile?.favoriteLines.map(id => {
      const line = transitApi.getLine(id);
      return <FeedbackPressable key={id} accessibilityRole="button" style={styles.row}
        onPress={() => router.push({ pathname:'/lines/[id]', params:{id} })}>
        {line ? <ServiceBadge mode={line.mode} line={id} /> : <Text variant="atlasFact">{id}</Text>}
        <Text variant="atlasBody" style={styles.grow}>{line ? line.from + (interfaceIsRTL() ? ' ← ' : ' → ') + line.to : t('Line','קו')}</Text>
      </FeedbackPressable>;
    })}
    {profile?.favoriteStations.map(id => <Preference key={id} label={transitApi.getStation(id)?.name ?? id}
      onPress={() => router.push({ pathname:'/station/[id]', params:{id} })} />)}
    {profile && !profile.favoriteLines.length && !profile.favoriteStations.length &&
      <AtlasNote>{t('Save a line or station with its star to find it here.','לחיצה על הכוכב בקו או בתחנה תוסיף אותם לכאן.')}</AtlasNote>}
    <AtlasHeading compact title={t('Preferences','העדפות')} />
    <AtlasFact label={t('Travel needs','צורכי נסיעה')} value={t('Not configured','לא הוגדרו')} />
    <AtlasFact label={t('Notifications','התראות')} value={t('Not connected','לא מחובר')} />
    <AtlasFact label={t('Language','שפה')} value={t('English','עברית')} />
    <Preference label={t('Privacy & data','פרטיות ונתונים')} onPress={() => router.push('/profile/privacy')} />
    <Preference label={t('Font licenses','רישיונות גופנים')} onPress={() => router.push('/profile/font-licenses')} />
    <AtlasFact label={t('Help & feedback','עזרה ומשוב')} value={t('Not connected','לא מחובר')} />
  </Screen>;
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
  return <Screen showBack={false} contentStyle={styles.container}>
    <View style={styles.back}><BackButton floating={false} accessibilityLabel={t('Go back','חזרה')} fallbackHref="/profile" /></View>
    <AtlasHeading eyebrow={t('Preferences','העדפות')} title={t('Privacy & data','פרטיות ונתונים')}
      detail={t('Choose whether Loba can learn from your journeys.','אפשר לבחור אם לובה תלמד מהנסיעות שלך.')} />
    <AtlasRule />
    <View style={styles.row}>
      <View style={styles.grow}><Text variant="atlasFact">{t('Personalized learning','למידה מותאמת אישית')}</Text>
        <Text variant="atlasBody">{!profile ? busy ? t('Loading…','בטעינה…') : t('Unavailable','לא זמין') : learning ? t('Enabled','מופעלת') : t('Disabled','כבויה')}</Text></View>
      <Switch accessibilityLabel={t('Personalized learning','למידה מותאמת אישית')} disabled={busy || !profile}
        value={learning} onValueChange={update} trackColor={{ true: atlas.action }} />
    </View>
    <AtlasNote>{learning ? t('Journey estimates adapt to your habits over time.','הערכות הנסיעה מותאמות בהדרגה להרגלים שלך.') : t('Journey estimates use default walking assumptions.','הערכות הנסיעה מבוססות על קצב הליכה רגיל.')}</AtlasNote>
    {error && <AtlasAction label={error + t(' Retry',' ניסיון חוזר')} onPress={retry} />}
    {profile?.learning && profile.walkingPace != null && <AtlasFact label={t('Walking pace','קצב הליכה')} value={profile.walkingPace + t(' km/h',' קמ״ש')} />}
    <AtlasNote>{t('You can change this anytime. This preview uses simulated data.','אפשר לשנות זאת בכל רגע. הנתונים בתצוגה זו מדומים.')}</AtlasNote>
    <AtlasAction label={t('Continue','המשך')} secondary onPress={() => router.canGoBack() ? router.back() : router.replace('/profile')} />
  </Screen>;
}

function Preference({label,onPress}:{label:string;onPress:()=>void}) {
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={styles.row}>
    <Text variant="atlasFact" style={styles.grow}>{label}</Text><Text accessible={false} variant="atlasFact">{forwardChevron()}</Text>
  </FeedbackPressable>;
}
const styles=StyleSheet.create({
  container:{backgroundColor:atlas.paper, gap:atlas.rowGap, paddingHorizontal:atlas.gutter},
  back:{alignItems:'flex-start'}, grow:{flex:1,minWidth:0},
  row:{flexDirection:'row',alignItems:'center',gap:atlas.rowGap,minHeight:atlas.touch,paddingVertical:8,
    borderBottomColor:atlas.rule,borderBottomWidth:StyleSheet.hairlineWidth},
});
