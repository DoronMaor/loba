import { catalogSearchTerm } from '@/services/transit/catalog-index';
import { forwardChevron, interfaceIsRTL } from '@/i18n/interface-locale';
import { AtlasHeading, AtlasAction, atlasCopy as t } from '@/components/ui/fold-atlas';
import { ServiceBadge } from '@/components/transit/service-badge';
import { useInputTypeface } from '@/components/ui/app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionGroup, SelectionOption } from '@/components/ui/selection-option';
import { modeName } from '@/i18n/transport-copy';
import { memo, useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { atlas, colors, radii, typography } from '@/theme/index';
import { transitApi, type TransitSearchKind, type TransitSearchResult } from '@/services/transit/transit';
import { StationSign } from '@/components/transit/station-sign';
import { FeedbackPressable } from '@/components/ui/feedback-pressable';
import { GhostList } from '@/components/ui/ghost-loader';
import { Icon } from '@/components/icons/icon';
import { Screen } from '@/components/ui/screen';

const tabs = [
  { id: 'lines', label: 'Lines' },
  { id: 'stations', label: 'Stations' },
] as const;


const entryKey = (entry: TransitSearchResult) => entry.id;

const SearchRow = memo(function SearchRow({ entry, onOpen }: { entry: TransitSearchResult; onOpen: (entry: TransitSearchResult) => void }) {
  const mode = modeName(entry.mode);
  const spokenLabel = entry.kind === 'lines'
    ? [mode + ' ' + entry.id, t('From ', 'מוצא: ') + entry.from, t('To ', 'יעד: ') + entry.to, entry.operator]
    : [entry.name, mode, t('Stop ', 'תחנה ') + entry.number,
       ...(entry.lines.length ? [t('Lines ', 'קווים ') + entry.lines.map(line => line.id).join(', ')] : [])];
  return (
    <FeedbackPressable accessibilityRole="button" accessibilityLabel={spokenLabel.join('. ')} onPress={() => onOpen(entry)} style={styles.card}>
      {entry.kind === 'lines'
        ? <ServiceBadge decorative mode={entry.mode} line={entry.id} />
        : <View style={styles.stationIcon}><StationSign mode={entry.mode} size={25} /></View>}
      <View style={styles.rowContent}>
        <Text style={styles.rowTitle}>{entry.kind === 'lines' ? entry.from + (interfaceIsRTL() ? ' ← ' : ' → ') + entry.to : entry.name}</Text>
        <Text style={styles.secondary}>{entry.kind === 'lines' ? entry.operator + ' · ' + modeName(entry.mode) : modeName(entry.mode) + t(' · Stop ',' · תחנה ') + entry.number}</Text>
        {entry.kind === 'stations' && entry.lines.length > 0 && (
          <View style={styles.lineChips}>
            {entry.lines.map((line) => <Text key={line.id} style={[styles.lineChip, { color: line.color }]}>{line.id}</Text>)}
          </View>
        )}
      </View>
      <Text style={styles.chevron}>{forwardChevron()}</Text>
    </FeedbackPressable>
  );
});

export function TransitSearchScreen() {
  const [kind, setKind] = useState<TransitSearchKind>('lines');
  const [queries, setQueries] = useState({ lines: '', stations: '' });
  const [recents, setRecents] = useState<Record<TransitSearchKind, TransitSearchResult[]>>({ lines: [], stations: [] });
  const morph = useMorph();
  useFocusEffect(useCallback(() => {
    setRecents({
      lines: transitApi.getRecentSearches('lines'),
      stations: transitApi.getRecentSearches('stations'),
    });
  }, []));

  const query = queries[kind];
  const inputFace = useInputTypeface(query, styles.input);
  const searchTerm = catalogSearchTerm(query);
  const hasQuery = searchTerm.length > 0;
  const results = useQuery({
    queryKey: ['transit-search', kind, searchTerm],
    queryFn: () => transitApi.search(kind, searchTerm),
    enabled: hasQuery,
  });
  const entries = hasQuery ? (results.data ?? []) : recents[kind];
  const placeholder = kind === 'lines' ? t('Line number or destination', 'מספר קו או יעד') : t('Station name, stop number, or line', 'שם תחנה, מספר תחנה או קו');

  const open = useCallback((entry: TransitSearchResult) => {
    transitApi.rememberSearch(entry.kind, entry.id);
    Keyboard.dismiss();
    if (entry.kind === 'lines') router.push({ pathname: '/lines/[id]', params: { id: entry.id } });
    else router.push({ pathname: '/station/[id]', params: { id: entry.id } });
  }, []);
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
        <View style={styles.search}>
          <Icon name="search" size={20} color={colors.inkMuted} />
          <TextInput
            value={query}
            onChangeText={(value) => setQueries((previous) => ({ ...previous, [kind]: value }))}
            accessibilityLabel={placeholder}
            placeholder={placeholder}
            placeholderTextColor={colors.inkSubtle}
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
              {hasQuery && <AtlasAction secondary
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
  lineChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  lineChip: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceMuted, fontSize: typeSize.eyebrow, fontWeight: typeWeight.extrabold },
  chevron: { color: colors.inkMuted, fontSize: typeSize.title },
  empty: { gap: atlas.rowGap, paddingVertical: 8 },
});
