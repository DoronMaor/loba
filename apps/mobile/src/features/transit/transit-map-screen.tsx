import type { ReactNode } from 'react';
import { router } from 'expo-router';
import { ScrollView, StyleSheet, Text, View } from 'react-native';
import { useSafeAreaInsets } from 'react-native-safe-area-context';
import { FeedbackPressable } from '@/components/feedback-pressable';
import { HomeMap } from '@/features/home/home-map';

export function TransitMapScreen({ children, map, favorite, onFavorite, kind }: {
  children: ReactNode;
  map: ReactNode;
  favorite: boolean;
  onFavorite: () => void;
  kind: 'line' | 'stop';
}) {
  const { top, bottom } = useSafeAreaInsets();
  return (
    <View style={styles.screen}>
      <HomeMap />
      <ScrollView contentContainerStyle={[styles.page, { paddingTop: top + 8, paddingBottom: bottom }]}>
        <View style={styles.mapHeader}>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel="Back" onPress={() => router.canGoBack() ? router.back() : router.replace('/search')} style={styles.mapButton}>
            <Text style={styles.arrow}>‹</Text>
          </FeedbackPressable>
          <FeedbackPressable accessibilityRole="button" accessibilityLabel={favorite ? 'Remove favorite ' + kind : 'Favorite ' + kind} accessibilityState={{ selected: favorite }} onPress={onFavorite} style={styles.mapButton}>
            <Text style={[styles.favorite, favorite && styles.favoriteActive]}>{favorite ? '★' : '☆'}</Text>
          </FeedbackPressable>
        </View>
        {map}
        <View style={styles.sheet}>{children}</View>
      </ScrollView>
    </View>
  );
}

export function TransitTabs<T extends string>({ labels, value, select }: { labels: readonly T[]; value: T; select: (value: T) => void }) {
  return (
    <View accessibilityRole="tablist" style={styles.tabs}>
      {labels.map((label) => (
        <FeedbackPressable key={label} accessibilityRole="tab" accessibilityState={{ selected: value === label }} onPress={() => select(label)} style={[styles.tab, value === label && styles.selected]}>
          <Text style={styles.tabText}>{label}</Text>
        </FeedbackPressable>
      ))}
    </View>
  );
}

const styles = StyleSheet.create({
  screen: { flex: 1, backgroundColor: '#e5e9e0' },
  page: { width: '100%', maxWidth: 520, alignSelf: 'center', flexGrow: 1 },
  mapHeader: { flexDirection: 'row', justifyContent: 'space-between', paddingHorizontal: 14 },
  mapButton: { width: 48, height: 48, borderRadius: 24, backgroundColor: '#fff', alignItems: 'center', justifyContent: 'center', boxShadow: '0px 4px 12px #24392b2b' },
  arrow: { color: '#25382e', fontSize: 26, fontWeight: '500' },
  favorite: { fontSize: 22, color: '#25382e' },
  favoriteActive: { color: '#24724a' },
  sheet: { minHeight: 380, flexGrow: 1, padding: 16, gap: 12, borderTopLeftRadius: 27, borderTopRightRadius: 27, backgroundColor: '#f9faf7' },
  tabs: { flexDirection: 'row', padding: 3, gap: 4, borderRadius: 14, backgroundColor: '#edf1eb' },
  tab: { flex: 1, minHeight: 48, borderRadius: 11, alignItems: 'center', justifyContent: 'center' },
  tabText: { color: '#304c3a', fontWeight: '700', fontSize: 13 },
  selected: { backgroundColor: '#dceadf' },
});
