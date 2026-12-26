import { message } from '@/i18n/interface-locale';
import { useTranslation } from 'react-i18next';
import { setLanguage, useLanguage, forwardChevron, interfaceIsRTL } from '@/i18n/interface-locale';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { ServiceBadge } from '@/components/transit/service-badge';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t } from '@/components/ui/fold-atlas';
import { GhostList } from '@/components/ui/ghost-loader';
import { Screen } from '@/components/ui/screen';
import { atlas, colors, spacing } from '@/theme/index';
import { useQuery } from '@tanstack/react-query';
import { savedPlacesQuery } from '@/services/places/saved-places-query';
import { profileApi } from '@/features/profile/api/profile';
import { backendClient } from '@/services/api/backend-client';
import { transitApi } from '@/services/transit/transit';
import { useRiderProfile } from '../hooks/use-rider-profile';

export function ProfileScreen() {
  useLanguage();
  const { profile, error, reload } = useRiderProfile();
  const { data: places, isError: placeError, refetch } = useQuery(savedPlacesQuery);
  const favoriteLines = profile?.favoriteLines ?? [];
  const favoriteStations = profile?.favoriteStations ?? [];
  const testFixtures = process.env.NODE_ENV === 'test' && !process.env.EXPO_PUBLIC_LOBA_API_URL;
  const favorites = useQuery({
    queryKey: ['transit', 'favorite-details', favoriteLines, favoriteStations],
    enabled: !testFixtures && !!(favoriteLines.length || favoriteStations.length),
    queryFn: async ({signal}) => {
      const [lines, stations] = await Promise.all([
        Promise.all(favoriteLines.map(id => backendClient.fetchLine(id, signal))),
        Promise.all(favoriteStations.map(id => backendClient.fetchStop(id, signal))),
      ]);
      return {lines, stations};
    },
    staleTime: 5 * 60_000,
  });
  return <Screen contentStyle={styles.container}>
    <AtlasHeading eyebrow={message('riderNotebook')} title={message('yourPlaces')} />
    {(['home','work'] as const).map(key => <AtlasFact key={key}
      label={key === 'home' ? message('home') : message('work')}
      value={places?.[key]?.name ?? (placeError ? message('unavailable') : places ? message('notSet') : message('loading'))} />)}
    {placeError && <AtlasAction secondary label={message('retrySavedPlaces')} onPress={() => void refetch()} />}
    <Preference label={message('myRides')} onPress={() => router.push('/rides')} />
    <AtlasHeading compact title={message('favorites')} />
    {error && <AtlasAction secondary label={error + t(' Retry',' ניסיון חוזר')} onPress={reload} />}
    {!profile && !error && <GhostList count={3} leading accessibilityLabel={message('loadingFavorites')} />}
    {favoriteLines.map((id, index) => {
      const fixture = testFixtures ? transitApi.getLine(id) : undefined;
      const line = favorites.data?.lines[index];
      const label = fixture ? fixture.from + (interfaceIsRTL() ? ' ← ' : ' → ') + fixture.to : line?.longName;
      const mode = fixture?.mode ?? (line?.mode === 'rail' ? 'train' : line?.mode === 'light_rail' ? 'lightRail' : 'bus');
      if (!line && !fixture) return <AtlasFact key={id} label={message('savedLine')} value={id} detail={message('notInTheCurrentCatalog')} />;
      return <FeedbackPressable key={id} accessibilityRole="button" style={styles.row}
        onPress={() => router.push({ pathname:'/lines/[id]', params:{id, ...(line ? {source:'gtfs'} : {})} })}>
        <ServiceBadge mode={mode} line={line?.shortName || id} />
        <Text variant="atlasBody" style={styles.grow}>{label}</Text>
      </FeedbackPressable>;
    })}
    {favoriteStations.map((id, index) => {
      const station = testFixtures ? transitApi.getStation(id) : favorites.data?.stations[index];
      return station ? <Preference key={id} label={station.name}
        onPress={() => router.push({ pathname:'/station/[id]', params:{id} })} />
        : <AtlasFact key={id} label={message('savedStation')} value={id} detail={message('notInTheCurrentCatalog')} />;
    })}
    {profile && !profile.favoriteLines.length && !profile.favoriteStations.length &&
      <AtlasNote>{message('emptyFavorites')}</AtlasNote>}
    <AtlasHeading compact title={message('preferences')} />
    <Preference label={message('privacyData')} onPress={() => router.push('/profile/privacy')} />
    <Preference label={message('fontLicenses')} onPress={() => router.push('/profile/font-licenses')} />
    <LanguagePreference />
    <View style={styles.statusSection}>
      <Text variant="atlasKicker">{message('comingLaterPreviewStatus')}</Text>
      <AtlasNote>{message('previewStatus')}</AtlasNote>
      <AtlasFact label={message('travelNeeds')} value={message('notConfigured')} />
      <AtlasFact label={message('notifications')} value={message('notConnected')} />
      <AtlasFact label={message('helpFeedback')} value={message('notConnected')} />
    </View>
  </Screen>;
}

export function PrivacyScreen() {
  const { profile, busy, error, save, reload } = useRiderProfile();
  const [optimisticLearning, setOptimisticLearning] = useState<boolean | undefined>(profile?.learning);
  const [requested,setRequested] = useState<boolean>();
  useEffect(() => {
    if (!busy) setOptimisticLearning(profile?.learning);
  }, [busy, profile?.learning, error]);
  const learning = optimisticLearning ?? profile?.learning ?? false;
  const update = (enabled: boolean) => {
    setRequested(enabled);
    setOptimisticLearning(enabled);
    void save(() => profileApi.setLearning(enabled));
  };
  const retry = () => { if (profile && requested !== undefined) update(requested); else reload(); };
  return <Screen showBack backFallback="/profile" contentStyle={styles.container}>
    <AtlasHeading eyebrow={message('preferences')} title={message('privacyData')}
      detail={message('learningPrompt')} />
    <AtlasRule />
    <View style={styles.row}>
      <View style={styles.grow}><Text variant="atlasFact">{message('personalizedLearning')}</Text>
        <Text variant="atlasBody">{!profile ? busy ? message('loading') : message('unavailable') : learning ? message('enabled') : message('disabled')}</Text></View>
      <Switch accessibilityLabel={message('personalizedLearning')} disabled={!profile}
        value={learning} onValueChange={update} trackColor={{ true: atlas.action }} />
    </View>
    <AtlasNote>{message('learningDisclosure')}</AtlasNote>
    {error && <AtlasAction label={error + t(' Retry',' ניסיון חוזר')} onPress={retry} />}
    {profile?.learning && profile.walkingPace != null && <AtlasFact label={message('walkingPace')} value={profile.walkingPace + t(' km/h',' קמ״ש')} />}
    <AtlasNote>{message('simulationDisclosure')}</AtlasNote>
  </Screen>;
}

function LanguagePreference() {
  const language = useLanguage();
  const { t } = useTranslation();
  const [failed, setFailed] = useState(false);
  return <View>
    <View style={styles.row}>
      <Text variant="atlasFact" style={styles.grow}>{t('language')}</Text>
      {(['he', 'en'] as const).map(option => (
        <FeedbackPressable key={option} accessibilityRole="radio"
          accessibilityState={{checked: language === option}}
          style={[styles.language, language === option && styles.selected]}
          onPress={() => {
            try {
              setLanguage(option);
              setFailed(false);
            } catch { setFailed(true); }
          }}>
          <Text variant="atlasFact">{option === 'he' ? 'עברית' : 'English'}</Text>
        </FeedbackPressable>
      ))}
    </View>
    {failed && <Text accessibilityRole="alert">{t('saveFailed')}</Text>}
  </View>;
}

function Preference({label,onPress}:{label:string;onPress:()=>void}) {
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={styles.row}>
    <Text variant="atlasFact" style={styles.grow}>{label}</Text><Text accessible={false} variant="atlasFact">{forwardChevron()}</Text>
  </FeedbackPressable>;
}
const styles=StyleSheet.create({
  language: {minHeight:48, justifyContent:'center', paddingHorizontal:12, borderRadius:atlas.radius},
  selected: {backgroundColor:colors.atlasSoft, borderWidth:2, borderColor:atlas.ink},
  container:{backgroundColor:atlas.paper, gap:atlas.rowGap, paddingHorizontal:atlas.gutter},
  grow:{flex:1,minWidth:0},
  row:{flexDirection:'row',alignItems:'center',gap:atlas.rowGap,minHeight:atlas.touch,paddingVertical:8,
    borderBottomColor:atlas.rule,borderBottomWidth:StyleSheet.hairlineWidth},
  statusSection:{marginTop:spacing.xs, padding:spacing.md, borderRadius:atlas.radius, backgroundColor:colors.atlasSoft, gap:atlas.rowGap},
});
