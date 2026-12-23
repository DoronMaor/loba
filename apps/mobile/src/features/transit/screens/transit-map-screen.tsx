import { AtlasSheet, atlasCopy as t } from '@/components/ui/fold-atlas';
import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionOption } from '@/components/ui/selection-option';
import { atlas, colors } from '@/theme/index';
import type { MapStop } from '@/features/home/lib/open-free-map-config';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/ui/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/ui/back-button';
import { FavoriteMapButton } from '../components/map-actions';
import { HomeMap } from '@/features/home/components/home-map';

export function TransitMapScreen({ children, station, favorite, onFavorite, kind }: {
  children: ReactNode;
  station: MapStop;
  favorite: boolean;
  onFavorite: () => void;
  kind: 'line' | 'stop';
}) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: top + 8, paddingBottom: bottom }]}>
        <View style={styles.map} accessibilityLabel={'Map of ' + station.name}>
          <HomeMap center={station.coordinates} stops={[station]} selectedStopId={station.id} />
          <View pointerEvents="box-none" style={styles.mapHeader}>
            <BackButton floating={false} fallbackHref="/search" style={styles.mapButton} />
            <FavoriteMapButton kind={kind} favorite={favorite} onPress={onFavorite} />
          </View>
        </View>
        <AtlasSheet style={styles.sheet}>{children}</AtlasSheet>
      </ScrollView>
    </View>
  );
}

export function TransitTabs<T extends string>({ labels, value, select }: { labels: readonly T[]; value: T; select: (value: T) => void }) {
  const localized: Record<string,string> = { Arrivals:t('Arrivals','הגעות'), Timetable:t('Timetable','לוח זמנים'), Stops:t('Stops','תחנות'), Departures:t('Departures','יציאות'), Vehicles:t('Vehicles','כלי רכב') };
  return (
    <View accessibilityRole="tablist"  style={styles.tabs}>
      {labels.map((label) => (
        <SelectionOption key={label} accessibilityRole="tab" selected={value === label} onPress={() => { if (value !== label) select(label); }} style={styles.tab}>
          {(color) => <Text style={[styles.tabText, { color }]}>{localized[label] ?? label}</Text>}
        </SelectionOption>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1 },
  map: { height: 160 },
  mapHeader: { position: 'absolute', top: 4, start: 0, end: 0, flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
  mapButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', boxShadow: `0px 4px 12px ${colors.shadow}` },
  sheet: { minHeight: 380, flexGrow: 1, gap: atlas.rowGap },
  tabs: { flexDirection: 'row', padding: 3, gap: 4, borderRadius: 14, backgroundColor: colors.surfaceMuted },
  tab: { minWidth: 0, paddingHorizontal: 3, paddingVertical: 4, flex: 1, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabText: { flexShrink: 1, textAlign: 'center', color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
});
