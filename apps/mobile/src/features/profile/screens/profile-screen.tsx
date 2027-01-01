import { lineLabels } from '@/services/transit/passenger-label';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { message } from '@/i18n/interface-locale';
import { useTranslation } from 'react-i18next';
import { setLanguage, useLanguage, interfaceIsRTL } from '@/i18n/interface-locale';
import { useEffect, useState } from 'react';
import { router } from 'expo-router';
import { StyleSheet, Switch, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { Icon, type iconPaths } from '@/components/icons/icon';
import { CompactBrand, Disclosure, Section } from '@/components/ui/grouped-list';
import { ServiceBadge } from '@/components/transit/service-badge';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { AtlasAction, AtlasFact, AtlasHeading, AtlasNote, AtlasRule, atlasCopy as t } from '@/components/ui/fold-atlas';
import { playHaptic } from '@/components/ui/selection-feedback';
import { GhostList } from '@/components/ui/ghost-loader';
import { Screen } from '@/components/ui/screen';
import { useTheme, themedStyles } from '@/theme/index';
import { setColorSchemePreference, useColorSchemePreference, type ColorSchemePreference } from '@/theme/color-scheme';
import { useQuery } from '@tanstack/react-query';
import { savedPlacesQuery } from '@/services/places/saved-places-query';
import { profileApi } from '@/features/profile/api/profile';
import { backendClient } from '@/services/api/backend-client';
import { transitApi } from '@/services/transit/transit';
import { useRiderProfile } from '../hooks/use-rider-profile';

export function ProfileScreen({ bottomPadding }: { bottomPadding?: number } = {}) {
  const styles = useStyles();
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
  return <Screen title={message('profile')} contentStyle={[styles.page, bottomPadding != null && { paddingBottom: bottomPadding }]}
    header={<CompactBrand />}>
    <View style={styles.group}>
      <Preference icon="history" label={message('myRides')} onPress={() => router.push('/rides')} />
    </View>
    <Section title={message('yourPlaces')} />
    <View style={styles.group}>
      {(['home', 'work'] as const).map(key => (
        <FeedbackPressable key={key} accessibilityRole="button"
          onPress={() => router.push({ pathname: '/profile/place', params: { slot: key } })}
          style={[styles.item, key === 'home' && styles.divider]}>
          <Glyph name={key} />
          <Text variant="body" style={styles.primary}>{message(key)}</Text>
          <Text variant="atlasBody" style={[styles.grow, {textAlign: interfaceIsRTL() ? 'left' : 'right'}]}>
            {places?.[key]?.name ?? (placeError ? message('unavailable') : places ? message('notSet') : message('loading'))}
          </Text>
          <Disclosure />
        </FeedbackPressable>
      ))}
      {placeError && <AtlasAction secondary label={message('retrySavedPlaces')} onPress={() => void refetch()} />}
    </View>
    <Section title={message('favorites')} />
    <View style={styles.group}>
      {error && <AtlasAction secondary label={error + t(' Retry',' ניסיון חוזר')} onPress={reload} />}
      {!profile && !error && <GhostList count={3} leading accessibilityLabel={message('loadingFavorites')} />}
      {favoriteLines.map((id, index) => {
        const fixture = testFixtures ? transitApi.getLine(id) : undefined;
        const line = favorites.data?.lines[index];
        const label = fixture ? fixture.from + (interfaceIsRTL() ? ' ← ' : ' → ') + fixture.to : line ? (line.destinationName ? t('Toward ', 'לכיוון ') : '') + lineLabels(line).title : undefined;
        const mode = fixture?.mode ?? (line?.mode === 'rail' ? 'train' : line?.mode === 'light_rail' ? 'lightRail' : 'bus');
        if (!line && !fixture) return <AtlasFact key={id} label={message('savedLine')} value={id} detail={message('notInTheCurrentCatalog')} />;
        return <FeedbackPressable key={id} accessibilityRole="button" style={styles.item}
          onPress={() => router.push({ pathname:'/lines/[id]', params:{id, ...(line ? {source:'gtfs'} : {})} })}>
          <ServiceBadge mode={mode} line={line?.shortName || id} />
          <Text variant="atlasBody" style={styles.grow}>{label}</Text>
          <Disclosure />
        </FeedbackPressable>;
      })}
      {favoriteStations.map((id, index) => {
        const station = testFixtures ? transitApi.getStation(id) : favorites.data?.stations[index];
        return station ? <Preference icon="pin" key={id} label={station.name}
          onPress={() => router.push({ pathname:'/station/[id]', params:{id} })} />
          : <AtlasFact key={id} label={message('savedStation')} value={id} detail={message('notInTheCurrentCatalog')} />;
      })}
      {profile && !profile.favoriteLines.length && !profile.favoriteStations.length &&
        <View style={styles.item}>
          <Glyph name="star" />
          <Text variant="atlasBody" style={styles.grow}>{message('emptyFavorites')}</Text>
        </View>}
    </View>
    <Section title={message('preferences')} />
    <View style={styles.group}>
      <ColorSchemePreferenceControl />
      <LanguagePreference />
      <Preference icon="lock" label={message('privacyData')} onPress={() => router.push('/profile/privacy')} />
    </View>
    <View style={[styles.group, styles.legal]}>
      <Preference icon="document" label={message('fontLicenses')} onPress={() => router.push('/profile/font-licenses')} />
    </View>
  </Screen>;
}

export function PrivacyScreen() {
  const { atlas } = useTheme();
  const styles = useStyles();
  const { profile, busy, error, save, reload } = useRiderProfile();
  const [optimisticLearning, setOptimisticLearning] = useState<boolean | undefined>(profile?.learning);
  const [requested,setRequested] = useState<boolean>();
  useEffect(() => {
    if (!busy) setOptimisticLearning(profile?.learning);
  }, [busy, profile?.learning, error]);
  const learning = optimisticLearning ?? profile?.learning ?? false;
  const update = (enabled: boolean) => {
    playHaptic('selection');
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

type GlyphName = keyof typeof iconPaths;

function Glyph({name}: {name: GlyphName}) {
  const { atlas } = useTheme();
  const styles = useStyles();
  return <View style={styles.tile}><Icon name={name} size={21} color={atlas.action} /></View>;
}

function Choice<T extends string>({label, icon, options, value, save, failure, fixedOrder}: {
  fixedOrder?: boolean;
  label: string;
  icon: GlyphName;
  options: {value: T; label: string}[];
  value: T;
  save: (value: T) => void;
  failure: string;
}) {
  const styles = useStyles();
  const [failed, setFailed] = useState(false);
  return <View style={[styles.choice, styles.divider]}>
    <View style={styles.caption}>
      <Glyph name={icon} />
      <Text variant="body" style={styles.label}>{label}</Text>
    </View>
    <SegmentedControl size="compact" role="radio" label={label} fixedOrder={fixedOrder}
      options={options} value={value} onChange={next => {
        try {
          save(next);
          setFailed(false);
        } catch { setFailed(true); }
      }} />
    {failed && <Text variant="atlasBody" accessibilityRole="alert">{failure}</Text>}
  </View>;
}

function ColorSchemePreferenceControl() {
  const { t } = useTranslation();
  const preference = useColorSchemePreference();
  return <Choice<ColorSchemePreference> label={t('appearance')} icon="appearance"
    value={preference} save={setColorSchemePreference} failure={t('appearanceSaveFailed')}
    options={[
      { value: 'system', label: t('appearanceSystem') },
      { value: 'light', label: t('appearanceLight') },
      { value: 'dark', label: t('appearanceDark') },
    ]} />;
}

function LanguagePreference() {
  const language = useLanguage();
  const { t } = useTranslation();
  return <Choice fixedOrder label={t('language')} icon="globe" value={language} save={setLanguage}
    failure={t('saveFailed')} options={[{value: 'en', label: 'English'}, {value: 'he', label: 'עברית'}]} />;
}

function Preference({icon, label, onPress}: {icon: GlyphName; label: string; onPress: () => void}) {
  const styles = useStyles();
  return <FeedbackPressable accessibilityRole="button" onPress={onPress} style={styles.item}>
    <Glyph name={icon} />
    <Text variant="body" style={styles.label}>{label}</Text>
    <Disclosure />
  </FeedbackPressable>;
}

const useStyles = themedStyles(({ atlas, colors }) => StyleSheet.create({
  page: {backgroundColor: atlas.paper, paddingHorizontal: atlas.gutter, gap: 8},
  group: {backgroundColor: colors.surface, borderRadius: 18, paddingHorizontal: 14, overflow: 'hidden'},
  legal: {marginTop: 16},
  item: {flexDirection: 'row', alignItems: 'center', gap: 12, minHeight: 58, paddingVertical: 10},
  primary: {color: atlas.ink},
  label: {flex: 1, color: atlas.ink},
  tile: {width: 32, height: 32, borderRadius: 9, alignItems: 'center', justifyContent: 'center', backgroundColor: atlas.soft},
  choice: {paddingVertical: 14, gap: 10},
  divider: {borderBottomWidth: StyleSheet.hairlineWidth, borderBottomColor: atlas.rule},
  caption: {flexDirection: 'row', alignItems: 'center', gap: 12},
  container:{backgroundColor:atlas.paper, gap:atlas.rowGap, paddingHorizontal:atlas.gutter},
  grow:{flex:1,minWidth:0},
  row:{flexDirection:'row',alignItems:'center',gap:atlas.rowGap,minHeight:atlas.touch,paddingVertical:8,
    borderBottomColor:atlas.rule,borderBottomWidth:StyleSheet.hairlineWidth},
}));
