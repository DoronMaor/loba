import { typeSize, typeWeight } from '@/theme/typography';
import { SelectionOption } from '@/components/selection-option';
import { colors } from '@/theme';
import type { ReactNode } from 'react';
import { ScrollView, StyleSheet, View } from 'react-native';
import { AppText as Text } from '@/components/app-text';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { BackButton } from '@/components/back-button';
import { FavoriteMapButton } from './map-actions';
import { StaticMapPreview } from '@/features/home/static-map-preview';

export function TransitMapScreen({ children, map, center, favorite, onFavorite, kind }: {
  children: ReactNode;
  map: ReactNode;
  center: [number, number];
  favorite: boolean;
  onFavorite: () => void;
  kind: 'line' | 'stop';
}) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: top + 8, paddingBottom: bottom }]}>
        <View style={styles.mapHeader}>
          <BackButton floating={false} fallbackHref="/search" style={styles.mapButton} />
          <FavoriteMapButton kind={kind} favorite={favorite} onPress={onFavorite} />
        </View>
        <View><StaticMapPreview center={center} />{map}</View>
        <View style={styles.sheet}>{children}</View>
      </ScrollView>
    </View>
  );
}

export function TransitTabs<T extends string>({ labels, value, select }: { labels: readonly T[]; value: T; select: (value: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {labels.map((label) => (
        <SelectionOption key={label} accessibilityRole="tab" selected={value === label} onPress={() => { if (value !== label) select(label); }} style={styles.tab}>
          {(color) => <Text style={[styles.tabText, { color }]}>{label}</Text>}
        </SelectionOption>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: colors.mapBg },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1 },
  mapHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
  mapButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: colors.surface, alignItems: 'center', justifyContent: 'center', boxShadow: `0px 4px 12px ${colors.shadow}` },
  sheet: { minHeight: 380, flexGrow: 1, padding: 16, gap: 12, borderTopLeftRadius: 27, borderTopRightRadius: 27, backgroundColor: colors.bg },
  tabs: { flexDirection: 'row', padding: 3, gap: 4, borderRadius: 14, backgroundColor: colors.surfaceMuted },
  tab: { minWidth: 0, paddingHorizontal: 3, paddingVertical: 4, flex: 1, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabText: { flexShrink: 1, textAlign: 'center', color: colors.inkMuted, fontWeight: typeWeight.bold, fontSize: typeSize.label },
});
