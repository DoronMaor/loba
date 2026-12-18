import { useCallback, useState } from 'react';
import { router, useFocusEffect } from 'expo-router';
import { FlashList } from '@shopify/flash-list';
import { useQuery } from '@tanstack/react-query';
import { Keyboard, StyleSheet, Text, TextInput, View } from 'react-native';
import { SafeAreaView } from 'react-native-safe-area-context';
import Svg, { Path } from 'react-native-svg';
import { transitApi, type TransitSearchKind, type TransitSearchResult, type TransportMode } from '@/api/transit';
import { BusStopSign } from '@/components/bus-stop-sign';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { Icon } from '@/components/icon';

const tabs = [
  { id: 'lines', label: 'Lines' },
  { id: 'stations', label: 'Stations' },
] as const;

export const transportLabels = { bus: 'Bus', train: 'Train', lightRail: 'Light rail' };

function TransportIcon({ mode }: { mode: TransportMode }) {
  if (mode === 'bus') return <BusStopSign size={25} />;
  return (
    <Svg width={24} height={24} viewBox="0 0 24 24">
      <Path d={mode === 'lightRail' ? 'm9 3 3-2 3 2m-3 0v3' : 'M9 4h6'} fill="none" stroke="#38594a" strokeWidth={1.65} strokeLinecap="round" />
      <Path d="M6 10a4 4 0 0 1 4-4h4a4 4 0 0 1 4 4v7a2 2 0 0 1-2 2H8a2 2 0 0 1-2-2Zm0 3h12m-9 6-2 3m8-3 2 3m-8-6h.1m5.9 0h.1" fill="none" stroke="#38594a" strokeWidth={1.65} strokeLinecap="round" strokeLinejoin="round" />
    </Svg>
  );
}

function SearchRow({ entry, onOpen }: { entry: TransitSearchResult; onOpen: () => void }) {
  return (
    <FeedbackPressable accessibilityRole="button" onPress={onOpen} style={styles.card}>
      {entry.kind === 'lines'
        ? <View style={[styles.lineIcon, { backgroundColor: entry.color }]}><Text style={styles.lineIconText}>{entry.id}</Text></View>
        : <View style={styles.stationIcon}><TransportIcon mode={entry.mode} /></View>}
      <View style={styles.rowContent}>
        <Text style={styles.rowTitle}>{entry.kind === 'lines' ? entry.from + ' → ' + entry.to : entry.name}</Text>
        <Text style={styles.secondary}>{entry.kind === 'lines' ? entry.operator + ' · ' + transportLabels[entry.mode] : transportLabels[entry.mode] + ' · Stop ' + entry.number}</Text>
        {entry.kind === 'stations' && entry.lines.length > 0 && (
          <View style={styles.lineChips}>
            {entry.lines.map((line) => <Text key={line.id} style={[styles.lineChip, { color: line.color }]}>{line.id}</Text>)}
          </View>
        )}
      </View>
      <Text style={styles.chevron}>›</Text>
    </FeedbackPressable>
  );
}

export function TransitSearchScreen() {
  const [kind, setKind] = useState<TransitSearchKind>('lines');
  const [queries, setQueries] = useState({ lines: '', stations: '' });
  const [recents, setRecents] = useState<Record<TransitSearchKind, TransitSearchResult[]>>({ lines: [], stations: [] });
  useFocusEffect(useCallback(() => {
    setRecents({
      lines: transitApi.getRecentSearches('lines'),
      stations: transitApi.getRecentSearches('stations'),
    });
  }, []));

  const query = queries[kind];
  const hasQuery = query.trim().length > 0;
  const results = useQuery({
    queryKey: ['transit-search', kind, query.trim()],
    queryFn: () => transitApi.search(kind, query),
    enabled: hasQuery,
  });
  const entries = hasQuery ? (results.data ?? []) : recents[kind];
  const placeholder = kind === 'lines' ? 'Line number or destination' : 'Station name, stop number, or line';

  function open(entry: TransitSearchResult) {
    transitApi.rememberSearch(entry.kind, entry.id);
    setQueries((previous) => ({ ...previous, [entry.kind]: '' }));
    Keyboard.dismiss();
    if (entry.kind === 'lines') router.push({ pathname: '/lines/[id]', params: { id: entry.id } });
    else router.push({ pathname: '/station/[id]', params: { id: entry.id } });
  }

  return (
    <SafeAreaView style={styles.screen}>
      <View style={styles.page}>
        <View style={styles.header}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Back to Home" onPress={() => router.canGoBack() ? router.back() : router.replace('/')} style={styles.back}>
            <Text style={styles.chevron}>‹</Text>
          </FeedbackPressable>
          <Text accessibilityRole="header" style={styles.heading}>Search</Text>
        </View>
        <View style={styles.tabs} accessibilityRole="tablist">
          {tabs.map((tab) => (
            <FeedbackPressable key={tab.id} accessibilityRole="tab" accessibilityState={{ selected: tab.id === kind }} onPress={() => setKind(tab.id)} style={[styles.tab, tab.id === kind && styles.activeTab]}>
              <Text style={[styles.tabLabel, tab.id === kind && styles.activeLabel]}>{tab.label}</Text>
            </FeedbackPressable>
          ))}
        </View>
        <View style={styles.search}>
          <Icon name="search" size={20} color="#41564a" />
          <TextInput
            value={query}
            onChangeText={(value) => setQueries((previous) => ({ ...previous, [kind]: value }))}
            accessibilityLabel={placeholder}
            placeholder={placeholder}
            placeholderTextColor="#626d64"
            autoCapitalize="none"
            autoCorrect={false}
            returnKeyType="search"
            style={styles.input}
          />
          {!!query && <FeedbackPressable accessibilityRole="button" accessibilityLabel="Clear search" onPress={() => setQueries((previous) => ({ ...previous, [kind]: '' }))} style={styles.clear}>
            <Text style={styles.chevron}>×</Text>
          </FeedbackPressable>}
        </View>
        <Text accessibilityRole="header" style={styles.listHeading}>{hasQuery ? 'Results' : 'Recently searched'}</Text>
        <FlashList
          key={kind}
          data={entries}
          keyExtractor={(entry) => entry.id}
          keyboardShouldPersistTaps="handled"
          contentContainerStyle={styles.list}
          renderItem={({ item }) => <SearchRow entry={item} onOpen={() => open(item)} />}
          ListEmptyComponent={<Text style={styles.empty}>{hasQuery ? (results.isPending ? 'Searching…' : 'No matches found.') : kind === 'lines' ? 'No recent lines.' : 'No recent stations.'}</Text>}
        />
      </View>
    </SafeAreaView>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#f7f8f5' },
  page: { flex: 1, width: '100%', maxWidth: 490, alignSelf: 'center', paddingHorizontal: 16, gap: 13 },
  header: { flexDirection: 'row', alignItems: 'center', gap: 10 },
  back: { width: 40, height: 44, alignItems: 'center', justifyContent: 'center' },
  heading: { fontSize: 29, color: '#1c2620', fontWeight: '800' },
  tabs: { flexDirection: 'row', gap: 4, padding: 4, borderRadius: 18, backgroundColor: '#e9ede8' },
  tab: { flex: 1, minHeight: 48, alignItems: 'center', justifyContent: 'center', borderRadius: 15 },
  activeTab: { backgroundColor: '#24342b' },
  tabLabel: { color: '#405347', fontWeight: '700', fontSize: 14 },
  activeLabel: { color: '#f4f8f2' },
  search: { flexDirection: 'row', alignItems: 'center', gap: 9, minHeight: 48, paddingHorizontal: 11, borderRadius: 15, borderWidth: 1, borderColor: '#dce4db', backgroundColor: '#fff' },
  input: { flex: 1, minWidth: 0, minHeight: 45, fontSize: 15, color: '#1c2620' },
  clear: { width: 48, height: 48, alignItems: 'center', justifyContent: 'center' },
  listHeading: { fontSize: 14, fontWeight: '800', color: '#3e5546' },
  list: { gap: 8, paddingBottom: 16 },
  card: { flexDirection: 'row', alignItems: 'center', padding: 12, gap: 11, borderRadius: 16, borderWidth: 1, borderColor: '#e1e7df', backgroundColor: '#fff' },
  lineIcon: { minWidth: 43, height: 43, paddingHorizontal: 6, borderRadius: 12, alignItems: 'center', justifyContent: 'center' },
  lineIconText: { color: '#fff', fontWeight: '800', fontSize: 14 },
  stationIcon: { width: 43, height: 43, borderRadius: 12, backgroundColor: '#eaf1e9', alignItems: 'center', justifyContent: 'center' },
  rowContent: { flex: 1, gap: 4 },
  rowTitle: { fontSize: 15, fontWeight: '800', color: '#1c2620' },
  secondary: { fontSize: 12, color: '#566359' },
  lineChips: { flexDirection: 'row', flexWrap: 'wrap', gap: 5 },
  lineChip: { paddingHorizontal: 7, paddingVertical: 3, borderRadius: 6, overflow: 'hidden', backgroundColor: '#eff2ef', fontSize: 11, fontWeight: '800' },
  chevron: { color: '#435a4c', fontSize: 24 },
  empty: { color: '#626d64', paddingVertical: 8 },
});
