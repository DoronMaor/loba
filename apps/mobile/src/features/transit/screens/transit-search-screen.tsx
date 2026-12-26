import { catalogSearchTerm } from '@/services/transit/catalog-index';
import { forwardChevron } from '@/i18n/interface-locale';
import { AtlasHeading, AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import { useInputTypeface } from '@/components/ui/app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionGroup, SelectionOption } from '@/components/ui/selection-option';
import { modeName } from '@/i18n/transport-copy';
import { memo, useEffect, useState, useCallback } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useQuery, useQueryClient } from '@tanstack/react-query';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { atlas, colors, radii, typography } from '@/theme/index';
import { mapBackendStop, type TransitSearchKind } from '@/services/transit/transit';
import { backendClient, getBackendApiBaseUrl, type BackendLine, type BackendStop } from '@/services/api/backend-client';
import { StationSign } from '@/components/transit/station-sign';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { GhostList } from '@/components/ui/ghost-loader';
import { Icon } from '@/components/icons/icon';
import { Screen } from '@/components/ui/screen';

const tabs = [
  { id: 'lines', label: 'Lines' },
  { id: 'stations', label: 'Stations' },
] as const;


type TransitSearchResult =
  | {kind: 'lines'; id: string; line: BackendLine}
  | {kind: 'stations'; id: string; stop: BackendStop};

const recentResults: Record<TransitSearchKind, TransitSearchResult[]> = {lines: [], stations: []};
const entryKey = (entry: TransitSearchResult) => entry.id;

const SearchRow = memo(function SearchRow({ entry, onOpen }: { entry: TransitSearchResult; onOpen: (entry: TransitSearchResult) => void }) {
  const rawMode = entry.kind === 'lines' ? entry.line.mode : entry.stop.mode;
  const mode = rawMode === 'rail' ? 'train' : rawMode === 'light_rail' ? 'lightRail' : 'bus';
  const title = entry.kind === 'lines' ? entry.line.longName || entry.line.shortName || entry.id : entry.stop.name;
  const number = entry.kind === 'lines' ? entry.line.shortName || entry.id : entry.stop.code || entry.id;
  const spokenLabel = entry.kind === 'lines' ? [modeName(mode), number, title]
    : [title, modeName(mode), t('Stop ', 'תחנה ') + number];
  return (
    <FeedbackPressable accessibilityRole="button" accessibilityLabel={spokenLabel.join('. ')} onPress={() => onOpen(entry)} style={styles.card}>
      {entry.kind === 'lines'
        ? <ServiceBadge decorative mode={mode} line={number} />
        : <View style={styles.stationIcon}><StationSign mode={mode} size={25} /></View>}
      <View style={styles.rowContent}>
        <Text style={styles.rowTitle}>{title}</Text>
        <Text style={styles.secondary}>{entry.kind === 'lines' ? modeName(mode) : modeName(mode) + t(' · Stop ',' · תחנה ') + number}</Text>
      </View>
      <Text style={styles.chevron}>{forwardChevron()}</Text>
    </FeedbackPressable>
  );
});

export function TransitSearchScreen() {
  const [stationMode, setStationMode] = useState<'rail' | 'light_rail'>();
  const [kind, setKind] = useState<TransitSearchKind>('lines');
  const [queries, setQueries] = useState({ lines: '', stations: '' });
  const [recents, setRecents] = useState(() => ({...recentResults}));
  const client = useQueryClient();
  const morph = useMorph();
  useFocusEffect(useCallback(() => setRecents({...recentResults}), []));

  const query = queries[kind];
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
  const results = useQuery({
    queryKey: ['transit-search', getBackendApiBaseUrl(), kind, searchTerm, railFilter],
    queryFn: async ({signal}): Promise<TransitSearchResult[]> => kind === 'lines'
      ? (await backendClient.fetchLines(searchTerm, 40, signal)).map(line => ({kind, id: line.id, line}))
      : (await backendClient.searchStops(searchTerm, signal, railFilter)).map(stop => ({kind, id: stop.id, stop})),
    enabled: searching,
  });
  const entries = hasQuery ? (results.isError ? [] : results.data ?? []) : recents[kind];
  const placeholder = kind === 'lines' ? t('Line number or destination', 'מספר קו או יעד') : t('Station name or stop number', 'שם תחנה או מספר תחנה');

  const open = useCallback((entry: TransitSearchResult) => {
    recentResults[entry.kind] = [entry, ...recentResults[entry.kind].filter(item => item.id !== entry.id)].slice(0, 8);
    Keyboard.dismiss();
    if (entry.kind === 'lines') {
      client.setQueryData(['transit', 'gtfs-line', getBackendApiBaseUrl(), entry.id], entry.line);
      router.push({ pathname: '/lines/[id]', params: { id: entry.id, source: 'gtfs' } });
    } else {
      client.setQueryData(['transit', 'gtfs-stop', entry.id], mapBackendStop(entry.stop));
      router.push({ pathname: '/station/[id]', params: { id: entry.id } });
    }
  }, [client]);
  const renderEntry = useCallback(({ item }: { item: TransitSearchResult }) => <SearchRow entry={item} onOpen={open} />, [open]);

  return (
    <Screen scroll={false} contentStyle={styles.page}>
      <AtlasHeading eyebrow={t('Network','רשת')} title={t('Search','חיפוש')} detail={t('Find a line or a station.','חיפוש קו או תחנה.')} />
      <SelectionGroup value={kind} style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((tab) => (
            <SelectionOption key={tab.id} optionKey={tab.id} accessibilityRole="tab" selected={tab.id === kind} onPress={() => setKind(tab.id)} style={styles.tab}>
              {(color) => <Text style={[styles.tabLabel, { color }]}>{tab.id === 'lines' ? t('Lines','קווים') : t('Stations','תחנות')}</Text>}
            </SelectionOption>
          ))}
        </SelectionGroup>
        {kind === 'stations' && <SelectionGroup value={stationMode ?? 'all'} style={styles.tabs}>
          {(['all', 'rail', 'light_rail'] as const).map(mode => (
            <SelectionOption key={mode} optionKey={mode} selected={(stationMode ?? 'all') === mode}
              onPress={() => setStationMode(mode === 'all' ? undefined : mode)} style={styles.tab}>
              {color => <Text style={[styles.tabLabel, {color}]}>{mode === 'all' ? t('All','הכול')
                : modeName(mode === 'rail' ? 'train' : 'lightRail')}</Text>}
            </SelectionOption>
          ))}
        </SelectionGroup>}
        <View style={styles.search}>
          <Icon name="search" size={20} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={(value) => setQueries((previous) => ({ ...previous, [kind]: value }))}
            accessibilityLabel={placeholder}
            placeholder={placeholder}
            placeholderTextColor={colors.inkSubtle}
            maxLength={80}
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={[styles.input, inputFace]}
          />
          {!!query && (
            <Animated.View entering={morph.entering} exiting={morph.exiting}>
              <FeedbackPressable accessibilityRole="button" accessibilityLabel={t('Clear search','ניקוי החיפוש')} onPress={() => setQueries((previous) => ({ ...previous, [kind]: '' }))} style={styles.clear}>
                <Text style={styles.chevron}>×</Text>
              </FeedbackPressable>
            </Animated.View>
          )}
        </View>
        <Text accessibilityRole="header" style={styles.listHeading}>{hasQuery ? t('Results','תוצאות') : t('Recently searched','חיפושים אחרונים')}</Text>
        <View key={kind} style={{ flex: 1 }}>
          <FlashList
            data={entries}
            keyExtractor={entryKey}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            renderItem={renderEntry}
            ListHeaderComponent={hasQuery && results.isError ? <FeedbackPressable accessibilityRole="button" onPress={() => void results.refetch()} style={styles.card}><Text style={styles.rowTitle}>{t('Couldn’t load results. Retry','התוצאות לא נטענו. ניסיון חוזר')}</Text></FeedbackPressable> : null}
            ListEmptyComponent={hasQuery && results.isError ? null : hasQuery && results.isPending ? (
              <GhostList count={4} leading trailing accessibilityLabel={t('Searching…','מחפש…')} />
            ) : <View style={styles.empty}>
              <Text style={styles.secondary}>{hasQuery ? t('No matches found.','לא נמצאו תוצאות.') : kind === 'lines' ? t('No recent lines.','עדיין אין קווים אחרונים.') : t('No recent stations.','עדיין אין תחנות אחרונות.')}</Text>
              {!!searchTerm && <AtlasAction secondary
                label={kind === 'lines' ? t('Search stations instead','חיפוש בתחנות במקום') : t('Search lines instead','חיפוש בקווים במקום')}
                onPress={() => { const other = kind === 'lines' ? 'stations' : 'lines'; setQueries(previous => ({ ...previous, [other]: query })); setKind(other); }} />}
            </View>}
          />
        </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: atlas.rowGap, backgroundColor: atlas.paper },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  tabLabel: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.description },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  input: { flex: 1, minWidth: 0, minHeight: 45, fontSize: typeSize.body, color: colors.ink },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  listHeading: { ...typography.eyebrow, fontSize: typeSize.label, color: atlas.muted },
  list: { paddingBottom: 16 },
  card: { flexDirection: 'row', alignItems: 'center', paddingVertical: 14, gap: 11, borderBottomWidth: StyleSheet.hairlineWidth, borderColor: atlas.rule },
  stationIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: atlas.soft, alignItems: 'center', justifyContent: 'center' },
  rowContent: { flex: 1, gap: 4 },
  rowTitle: typography.body,
  secondary: typography.hint,
  chevron: { color: colors.inkMuted, fontSize: typeSize.title },
  empty: { gap: atlas.rowGap, paddingVertical: 8 },
});
