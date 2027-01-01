import { CloseButton } from '@/components/ui/close-button';
import { ConfirmationDialog } from '@/components/ui/confirmation-dialog';
import { mapBackendMode } from '@/services/transit/transport-mode';
import { cleanName, lineLabels } from '@/services/transit/passenger-label';
import { useSearchLocation } from '../../home/hooks/search-location';
import { catalogSearchTerm } from '@/services/transit/catalog-index';
import { CompactBrand, Disclosure, Section } from '@/components/ui/grouped-list';
import { AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import { useInputTypeface } from '@/components/ui/app-text';
import { typeSize } from '@/theme/typography';
import { SegmentedControl } from '@/components/ui/segmented-control';
import { modeName } from '@/i18n/transport-copy';
import { memo, useEffect, useRef, useState, useCallback } from 'react';
import { router, useFocusEffect, usePreventRemove } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { BackHandler, Keyboard, Platform, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { useTheme, themedStyles } from '@/theme/index';
import { mapBackendStop, type TransitSearchKind } from '@/services/transit/transit';
import { backendClient, getBackendApiBaseUrl } from '@/services/api/backend-client';
import { StationSign } from '@/components/transit/station-sign';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { GhostList } from '@/components/ui/ghost-loader';
import { Icon } from '@/components/icons/icon';
import { playHaptic } from '@/components/ui/selection-feedback';
import { Screen } from '@/components/ui/screen';

import { clearRecents, removeRecent, rememberSearch, searchHistory, type TransitSearchResult } from '../lib/search-history';

const entryKey = (entry: TransitSearchResult) => entry.id;

const SearchRow = memo(function SearchRow({ entry, first, last, onOpen, onRemove }: { onRemove?: (entry: TransitSearchResult) => void; first: boolean; last: boolean; entry: TransitSearchResult; onOpen: (entry: TransitSearchResult) => void }) {
  const styles = useStyles();
  const rawMode = entry.kind === 'lines' ? entry.line.mode : entry.stop.mode;
  const mode = mapBackendMode(rawMode ?? 'bus');
  const labels = entry.kind === 'lines' ? lineLabels(entry.line) : undefined;
  const title = entry.kind === 'stations' ? cleanName(entry.stop.name)
    : labels?.destination ? t('Toward ', 'לכיוון ') + labels.destination : labels?.title;
  const nearest = entry.kind === 'lines' && cleanName(entry.line.nearestStopName);
  const contextLabel = nearest ? t('Nearest stop: ', 'תחנה קרובה: ') + nearest
    : labels?.origin ? t('From: ', 'תחנת מוצא: ') + labels.origin : undefined;
  const number = entry.kind === 'lines' ? entry.line.shortName || entry.id : entry.stop.code || entry.id;
  const meters = entry.kind === 'lines' ? entry.line.distanceMeters : entry.stop.distanceMeters;
  const distance = meters == null ? undefined : meters < 100 ? t('Under 100 m', 'פחות מ־100 מ׳')
    : meters < 1000 ? Math.round(meters / 10) * 10 + t(' m', ' מ׳') : (meters / 1000).toFixed(1) + t(' km', ' ק״מ');
  const secondary = entry.kind === 'lines'
    ? [contextLabel ? undefined : modeName(mode), entry.line.agencyName, distance].filter(Boolean).join(' · ')
    : [entry.stop.city && !title?.includes(entry.stop.city) ? entry.stop.city : modeName(mode),
        t('Stop ', 'תחנה ') + number, distance].filter(Boolean).join(' · ');
  const spokenLabel = entry.kind === 'lines'
    ? [modeName(mode), number, title, contextLabel, entry.line.agencyName, distance].filter(Boolean)
    : [title, modeName(mode), t('Stop ', 'תחנה ') + number, entry.stop.city, distance].filter(Boolean);
  return (
    <View style={[styles.card, first && styles.first, last && styles.last]}>
      <FeedbackPressable accessibilityRole="button" accessibilityLabel={spokenLabel.join('. ')} onPress={() => onOpen(entry)} style={styles.openRow}>
        {entry.kind === 'lines'
          ? <ServiceBadge decorative mode={mode} line={number} />
          : <View style={styles.stationIcon}><StationSign mode={mode} size={25} /></View>}
        <View style={styles.rowContent}>
          <Text style={styles.rowTitle} numberOfLines={2}>{title}</Text>
          {!!contextLabel && <Text style={styles.secondary} numberOfLines={2}>{contextLabel}</Text>}
          {!!secondary && <Text style={styles.secondary} numberOfLines={1}>{secondary}</Text>}
        </View>
        {!onRemove && <Disclosure />}
      </FeedbackPressable>
      {onRemove && (
        <CloseButton variant="small-subtle"
          accessibilityLabel={t('Remove from recent searches: ', 'הסרה מחיפושים אחרונים: ') + spokenLabel.join('. ')}
          onPress={() => onRemove(entry)} />
      )}
    </View>
  );
});

export function TransitSearchScreen({ bottomPadding }: { bottomPadding?: number } = {}) {
  const { atlas } = useTheme();
  const styles = useStyles();
  const [stationMode, setStationMode] = useState<'rail' | 'light_rail'>();
  const [recents, setRecents] = useState(searchHistory);
  const {kind} = recents;
  const setKind = useCallback((next: TransitSearchKind) => {
    setRecents(rememberSearch(next));
  }, []);
  const [queries, setQueries] = useState({ lines: '', stations: '' });
  const client = useQueryClient();
  const morph = useMorph();
  useFocusEffect(useCallback(() => setRecents(searchHistory()), []));

  const query = queries[kind];
  const [inputFocused, setInputFocused] = useState(false);
  const clearQuery = useCallback(() => {
    setQueries(previous => ({...previous, [kind]: ''}));
  }, [kind]);
  const dismissInput = useCallback(() => {
    setInputFocused(false);
    Keyboard.dismiss();
  }, []);
  const handleBack = useCallback(() => {
    if (inputFocused) dismissInput();
    else if (query) clearQuery();
    else return false;
    return true;
  }, [inputFocused, dismissInput, query, clearQuery]);

  const interceptIOSBack = Platform.OS === 'ios' && (inputFocused || !!query);
  usePreventRemove(interceptIOSBack, ({data, repeat}) => {
    if (data.action.type === 'GO_BACK' || data.action.type === 'POP') handleBack();
    else repeat();
  });

  useFocusEffect(useCallback(() => {
    const back = BackHandler.addEventListener('hardwareBackPress', handleBack);
    // Android's keyboard can consume Back before it reaches BackHandler.
    const hide = Platform.OS === 'android' && inputFocused
      ? Keyboard.addListener('keyboardDidHide', dismissInput) : undefined;
    return () => {
      back.remove();
      hide?.remove();
    };
  }, [handleBack, inputFocused, dismissInput]));
  const inputFace = useInputTypeface(query, styles.input);
  const searchTerm = catalogSearchTerm(query);
  const railFilter = kind === 'stations' ? stationMode : undefined;
  const hasQuery = searchTerm.length > 0 || !!railFilter;
  const [settledTerm, setSettledTerm] = useState('');
  useEffect(() => {
    const timer = setTimeout(() => setSettledTerm(searchTerm), 250);
    return () => clearTimeout(timer);
  }, [searchTerm]);
  const searching = hasQuery && settledTerm === searchTerm;
  const near = useSearchLocation();
  const results = useQuery({
    queryKey: ['transit-search', getBackendApiBaseUrl(), kind, searchTerm, railFilter, near?.key],
    ...(near && {gcTime: 120_000, meta: {searchRevision: near.key}}),
    queryFn: async ({signal}): Promise<TransitSearchResult[]> => kind === 'lines'
      ? (await backendClient.fetchLines(searchTerm, 40, signal, near)).map(line => ({kind, id: line.id, line}))
      : (await backendClient.searchStops(searchTerm, signal, railFilter, near)).map(stop => ({kind, id: stop.id, stop})),
    enabled: searching,
  });
  const entries = hasQuery ? (results.isError ? [] : results.data ?? []) : recents[kind];
  const placeholder = kind === 'lines' ? t('Line number or destination', 'מספר קו או יעד') : t('Station name or stop number', 'שם תחנה או מספר תחנה');

  const open = useCallback((entry: TransitSearchResult) => {
    if (entry.kind === 'lines') entry = {...entry, line: {...entry.line, distanceMeters: undefined, nearestStopName: undefined}};
    setRecents(rememberSearch(entry.kind, entry));
    Keyboard.dismiss();
    if (entry.kind === 'lines') {
      client.setQueryData(['transit', 'gtfs-line', getBackendApiBaseUrl(), entry.id], entry.line);
      router.push({ pathname: '/lines/[id]', params: { id: entry.id, source: 'gtfs' } });
    } else {
      client.setQueryData(['transit', 'gtfs-stop', entry.id], mapBackendStop(entry.stop));
      router.push({ pathname: '/station/[id]', params: { id: entry.id } });
    }
  }, [client]);
  const remove = useCallback((entry: TransitSearchResult) => {
    playHaptic('selection');
    setRecents(removeRecent(entry));
  }, []);
  const [clearing, setClearing] = useState(false);
  function confirmClear() {
    playHaptic('warning');
    Keyboard.dismiss();
    setClearing(true);
  }
  const entryCountRef = useRef(entries.length);
  entryCountRef.current = entries.length;
  const renderEntry = useCallback(({ item, index }: { item: TransitSearchResult; index: number }) => (
    <SearchRow entry={item} first={index === 0} last={index === entryCountRef.current - 1} onOpen={open} onRemove={hasQuery ? undefined : remove} />
  ), [open, hasQuery]);

  return (
    <Screen onBackPress={interceptIOSBack ? handleBack : undefined} scroll={false} title={t('Search','חיפוש')} header={<CompactBrand />} contentStyle={styles.page}>
      <View style={styles.search}>
        <Icon name="search" size={20} color={atlas.muted} />
        <TextInput
          onFocus={() => { setInputFocused(true); }}
          onBlur={() => { setInputFocused(false); }}
          value={query}
          onChangeText={(value) => setQueries((previous) => ({ ...previous, [kind]: value }))}
          accessibilityLabel={placeholder}
          placeholder={placeholder}
          placeholderTextColor={atlas.muted}
          maxLength={80}
          autoCapitalize="none"
          autoCorrect={false}
          returnKeyType="search"
          style={[styles.input, inputFace]}
        />
        {!!query && (
          <Animated.View entering={morph.entering} exiting={morph.exiting}>
            <CloseButton accessibilityLabel={t('Clear search','ניקוי החיפוש')} onPress={clearQuery} />
          </Animated.View>
        )}
      </View>
      <SegmentedControl<TransitSearchKind> role="tab" value={kind} onChange={setKind}
        options={[
          {value: 'lines', label: t('Lines','קווים')},
          {value: 'stations', label: t('Stations','תחנות')},
        ]} />
      {kind === 'stations' && (
        <SegmentedControl<'all' | 'rail' | 'light_rail'> role="button" value={stationMode ?? 'all'}
          onChange={mode => setStationMode(mode === 'all' ? undefined : mode)}
          options={[
            {value: 'all', label: t('All','הכול')},
            {value: 'rail', label: modeName('train')},
            {value: 'light_rail', label: modeName('lightRail')},
          ]} />
      )}
      <View style={styles.sectionBar}>
        <View style={{flex: 1}}>
          <Section title={hasQuery ? t('Results','תוצאות') : t('Recently searched','חיפושים אחרונים')} />
        </View>
        {!hasQuery && entries.length > 0 && (
          <FeedbackPressable accessibilityRole="button" onPress={confirmClear} style={styles.clearAll}>
            <Text style={{color: atlas.action}}>{t('Clear all', 'ניקוי הכול')}</Text>
          </FeedbackPressable>
        )}
      </View>
      <View key={kind} style={{ flex: 1 }}>
        <FlashList
          data={entries}
          extraData={entries.length}
          keyExtractor={entryKey}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={{ paddingBottom: bottomPadding ?? 16 }}
          renderItem={renderEntry}
          ListHeaderComponent={hasQuery && results.isError ? <FeedbackPressable accessibilityRole="button" onPress={() => void results.refetch()} style={[styles.card, styles.first, styles.last, {padding: 14}]}><Text style={styles.rowTitle}>{t('Couldn’t load results. Retry','התוצאות לא נטענו. ניסיון חוזר')}</Text></FeedbackPressable> : null}
          ListEmptyComponent={hasQuery && results.isError ? null : hasQuery && results.isPending ? (
            <GhostList count={4} leading trailing accessibilityLabel={t('Searching…','מחפש…')} />
          ) : <View style={styles.empty}>
            <View style={styles.emptyIcon}>
              <Icon name={hasQuery ? 'search' : 'history'} size={24} color={atlas.action} />
            </View>
            <Text style={[styles.secondary, styles.center]}>{hasQuery ? t('No matches found.','לא נמצאו תוצאות.') : kind === 'lines' ? t('No recent lines.','עדיין אין קווים אחרונים.') : t('No recent stations.','עדיין אין תחנות אחרונות.')}</Text>
            {!!searchTerm && <AtlasAction secondary
              label={kind === 'lines' ? t('Search stations instead','חיפוש בתחנות במקום') : t('Search lines instead','חיפוש בקווים במקום')}
              onPress={() => { const other = kind === 'lines' ? 'stations' : 'lines'; setQueries(previous => ({ ...previous, [other]: query })); setKind(other); }} />}
          </View>}
        />
      </View>
      {clearing && (
        <ConfirmationDialog
          title={t('Clear recent searches?', 'לנקות את החיפושים האחרונים?')}
          detail={t('This removes all recent lines and stations.', 'כל הקווים והתחנות מהחיפושים האחרונים יימחקו.')}
          action={t('Clear all', 'ניקוי הכול')}
          onCancel={() => setClearing(false)}
          onConfirm={() => { setClearing(false); setRecents(clearRecents()); }}
        />
      )}
    </Screen>
  );
}

const useStyles = themedStyles(({ atlas, colors, typography }) => StyleSheet.create({
  page: { gap: 8, backgroundColor: atlas.paper, paddingBottom: 0 },
  search: { flexDirection: 'row', alignItems: 'center', gap: 10, minHeight: 50, paddingStart: 14, paddingEnd: 4, borderRadius: 16, backgroundColor: colors.surface },
  input: { flex: 1, minWidth: 0, minHeight: 46, fontSize: typeSize.body, color: atlas.ink },
  sectionBar: { flexDirection: 'row', alignItems: 'flex-end' },
  clearAll: { minHeight: 44, justifyContent: 'center', paddingHorizontal: 12, paddingTop: 12 },
  openRow: { flex: 1, flexDirection: 'row', alignItems: 'center', paddingHorizontal: 14, paddingVertical: 13, gap: 12 },
  card: { flexDirection: 'row', alignItems: 'center',
    backgroundColor: colors.surface, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
  first: { borderTopLeftRadius: 18, borderTopRightRadius: 18 },
  last: { borderBottomLeftRadius: 18, borderBottomRightRadius: 18, borderBottomWidth: 0 },
  stationIcon: { width: 40, height: 40, borderRadius: 11, backgroundColor: atlas.soft, alignItems: 'center', justifyContent: 'center' },
  rowContent: { flex: 1, gap: 3 },
  rowTitle: { ...typography.body, color: atlas.ink },
  secondary: { ...typography.hint, color: atlas.muted },
  center: { textAlign: 'center' },
  empty: { gap: 12, padding: 24, backgroundColor: colors.surface, borderRadius: 18 },
  emptyIcon: { alignSelf: 'center', padding: 10, backgroundColor: atlas.soft, borderRadius: 14 },
}));
