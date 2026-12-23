import { forwardChevron, interfaceIsRTL } from '@/i18n/interface-locale';
import { useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { ServiceBadge } from '@/components/transit/service-badge';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t } from '@/components/ui/fold-atlas';
import { BackButton } from '@/components/ui/back-button';
import { Screen } from '@/components/ui/screen';
import { atlas } from '@/theme/index';
import { useQuery } from '@tanstack/react-query';
import { savedPlacesQuery } from '@/services/places/saved-places-query';
import { profileApi } from '@/features/profile/api/profile';
import { transitApi } from '@/services/transit/transit';
import { useRiderProfile } from '../hooks/use-rider-profile';

export function ProfileScreen() {
  const { profile, error, reload } = useRiderProfile();
  const { data: places, isError: placeError, refetch } = useQuery(savedPlacesQuery);
  return <Screen contentStyle={styles.container}>
    <AtlasHeading eyebrow={t('Rider notebook','פנקס הנסיעות')} title={t('Your places','המקומות שלך')} />
    {(['home','work'] as const).map(key => <AtlasFact key={key}
      label={key === 'home' ? t('Home','בית') : t('Work','עבודה')}
      value={places?.[key]?.name ?? (placeError ? t('Unavailable','לא זמין') : places ? t('Not set','לא הוגדר') : t('Loading…','בטעינה…'))} />)}
    {placeError && <AtlasAction secondary label={t('Retry saved places','טעינה מחדש של המקומות')} onPress={() => void refetch()} />}
    <Preference label={t('My rides','הנסיעות שלי')} onPress={() => router.push('/rides')} />
    <AtlasHeading compact title={t('Favorites','מועדפים')} />
    {error && <AtlasAction secondary label={error + t(' Retry',' ניסיון חוזר')} onPress={reload} />}
    {!profile && !error && <AtlasNote>{t('Loading favorites…','המועדפים בטעינה…')}</AtlasNote>}
    {profile?.favoriteLines.map(id => {
      const line = transitApi.getLine(id);
      if (!line) return <AtlasFact key={id} label={t('Saved line','קו שמור')} value={id} detail={t('Not in the current catalog','לא נמצא בקטלוג הנוכחי')} />;
      return <FeedbackPressable key={id} accessibilityRole="button" style={styles.row}
        onPress={() => router.push({ pathname:'/lines/[id]', params:{id} })}>
        <ServiceBadge mode={line.mode} line={id} />
        <Text variant="atlasBody" style={styles.grow}>{line.from + (interfaceIsRTL() ? ' ← ' : ' → ') + line.to}</Text>
      </FeedbackPressable>;
    })}
    {profile?.favoriteStations.map(id => {
      const station = transitApi.getStation(id);
      return station ? <Preference key={id} label={station.name}
        onPress={() => router.push({ pathname:'/station/[id]', params:{id} })} />
        : <AtlasFact key={id} label={t('Saved station','תחנה שמורה')} value={id} detail={t('Not in the current catalog','לא נמצא בקטלוג הנוכחי')} />;
    })}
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
      detail={t('Choose your learning preference for this preview.','אפשר לבחור העדפת למידה לתצוגה המקדימה.')} />
    <AtlasRule />
    <View style={styles.row}>
      <View style={styles.grow}><Text variant="atlasFact">{t('Personalized learning','למידה מותאמת אישית')}</Text>
        <Text variant="atlasBody">{!profile ? busy ? t('Loading…','בטעינה…') : t('Unavailable','לא זמין') : learning ? t('Enabled','מופעלת') : t('Disabled','כבויה')}</Text></View>
      <Switch accessibilityLabel={t('Personalized learning','למידה מותאמת אישית')} disabled={busy || !profile}
        value={learning} onValueChange={update} trackColor={{ true: atlas.action }} />
    </View>
    <AtlasNote>{t('This preview saves your preference on this device. It does not learn your walking pace or adjust journey estimates.','ההעדפה נשמרת במכשיר הזה. התצוגה המקדימה אינה לומדת את קצב ההליכה או משנה את הערכות הנסיעה.')}</AtlasNote>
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
