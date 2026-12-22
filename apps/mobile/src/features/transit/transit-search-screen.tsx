import { forwardChevron } from '@/theme/interface-locale';
import { ServiceBadge } from '@/components/service-badge';
import { useInputTypeface } from '@/components/app-text';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionOption } from '@/components/selection-option';
import { transportLabels } from '@/api/transport-mode';
import { memo, useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { Keyboard, StyleSheet, TextInput, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import Animated from 'react-native-reanimated';
import { useMorph } from '@/animations/use-morph';
import { colors, radii, typography } from '@/theme';
import { transitApi, type TransitSearchKind, type TransitSearchResult } from '@/api/transit';
import { StationSign } from '@/components/station-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';
import { Screen } from '@/components/screen';

const tabs = [
  { id: 'lines', label: 'Lines' },
  { id: 'stations', label: 'Stations' },
] as const;


const entryKey = (entry: TransitSearchResult) => entry.id;

const SearchRow = memo(function SearchRow({ entry, onOpen }: { entry: TransitSearchResult; onOpen: (entry: TransitSearchResult) => void }) {
  return (
    <FeedbackPressable accessibilityRole="button" onPress={() => onOpen(entry)} style={styles.card}>
      {entry.kind === 'lines'
        ? <ServiceBadge mode={entry.mode} line={entry.id} />
        : <View style={styles.stationIcon}><StationSign mode={entry.mode} size={25} /></View>}
      <View style={styles.rowContent}>
        <Text style={styles.rowTitle}>{entry.kind === 'lines' ? entry.from + ' → ' + entry.to : entry.name}</Text>
        <Text style={styles.secondary}>{entry.kind === 'lines' ? entry.operator + ' · ' + transportLabels[entry.mode] : transportLabels[entry.mode] + ' · Stop ' + entry.number}</Text>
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
  const hasQuery = query.trim().length > 0;
  const results = useQuery({
    queryKey: ['transit-search', kind, query.trim()],
    queryFn: () => transitApi.search(kind, query),
    enabled: hasQuery,
  });
  const entries = hasQuery ? (results.data ?? []) : recents[kind];
  const placeholder = kind === 'lines' ? 'Line number or destination' : 'Station name, stop number, or line';

  const open = useCallback((entry: TransitSearchResult) => {
    transitApi.rememberSearch(entry.kind, entry.id);
    Keyboard.dismiss();
    if (entry.kind === 'lines') router.push({ pathname: '/lines/[id]', params: { id: entry.id } });
    else router.push({ pathname: '/station/[id]', params: { id: entry.id } });
  }, []);
  const renderEntry = useCallback(({ item }: { item: TransitSearchResult }) => <SearchRow entry={item} onOpen={open} />, [open]);

  return (
    <Screen title="Search" scroll={false} contentStyle={styles.page}>
      <Text style={styles.secondary}>Sample lines and stations</Text>
      <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((tab) => (
            <SelectionOption key={tab.id} accessibilityRole="tab" selected={tab.id === kind} onPress={() => setKind(tab.id)} style={styles.tab}>
              {(color) => <Text style={[styles.tabLabel, { color }]}>{tab.label}</Text>}
            </SelectionOption>
          ))}
        </View>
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
              <FeedbackPressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQueries((previous) => ({ ...previous, [kind]: '' }))} style={styles.clear}>
                <Text style={styles.chevron}>×</Text>
              </FeedbackPressable>
            </Animated.View>
          )}
        </View>
        <Text accessibilityRole="header" style={styles.listHeading}>{hasQuery ? 'Results' : 'Recently searched'}</Text>
        <View key={kind} style={{ flex: 1 }}>
          <FlashList
            data={entries}
            keyExtractor={entryKey}
            keyboardShouldPersistTaps="handled"
            contentContainerStyle={styles.list}
            renderItem={renderEntry}
            ListHeaderComponent={hasQuery && results.isError ? <FeedbackPressable accessibilityRole="button" onPress={() => void results.refetch()} style={styles.card}><Text style={styles.rowTitle}>Couldn’t load results. Retry</Text></FeedbackPressable> : null}
            ListEmptyComponent={hasQuery && results.isError ? null : <Text style={styles.empty}>{hasQuery ? (results.isPending ? 'Searching…' : 'No matches found.') : kind === 'lines' ? 'No recent lines.' : 'No recent stations.'}</Text>}
          />
        </View>
    </Screen>
  );
}

const styles = StyleSheet.create({
  page: { gap: 13 },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: radii.lg, backgroundColor: colors.surfaceMuted },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  tabLabel: { color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.description },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1, borderColor: colors.borderSoft, backgroundColor: colors.surface },
  input: { flex: 1, minWidth: 0, minHeight: 45, fontSize: typeSize.body, color: colors.ink },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  listHeading: { ...typography.eyebrow, fontSize: typeSize.label, color: colors.accent },
  list: { gap: 8, paddingBottom: 16 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 11, borderRadius: radii.lg, borderWidth: 1, borderColor: colors.border, backgroundColor: colors.surface },
  lineIcon: { minWidth: 43, height: 43, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  lineIconText: { color: colors.white, fontWeight: typeWeight.extrabold, fontSize: typeSize.description },
  stationIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: colors.accentSoft, alignItems: 'center', justifyContent: 'center' },
  rowContent: { flex: 1, gap: 4 },
  rowTitle: typography.body,
  secondary: typography.hint,
  lineChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  lineChip: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', backgroundColor: colors.surfaceMuted, fontSize: typeSize.eyebrow, fontWeight: typeWeight.extrabold },
  chevron: { color: colors.inkMuted, fontSize: typeSize.title },
  empty: { ...typography.description, paddingVertical: 8 },
});
